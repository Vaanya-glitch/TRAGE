import type {
  AlignmentState,
  FrameId,
  FrameInfo,
  MotionSample,
  SolverOutput,
  Vec2,
} from './types';

const EPS = 1e-9;

function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

function norm(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

function computeAlignment(vel: Vec2, acc: Vec2): AlignmentState {
  const vMag = norm(vel);
  const aMag = norm(acc);
  if (vMag < EPS || aMag < EPS) return 'zero';
  const d = dot(vel, acc);
  if (d > EPS) return 'align';
  if (d < -EPS) return 'oppose';
  return 'zero';
}

function interpolateSample(samples: MotionSample[], t: number): MotionSample {
  if (samples.length === 0) {
    return {
      t,
      pos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      acc: { x: 0, y: 0 },
      speed: 0,
      cumulativeDistance: 0,
      cumulativeDisplacement: { x: 0, y: 0 },
      phaseIndex: 0,
      alignment: 'zero',
    };
  }

  if (t <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last;

  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    if (t <= curr.t) {
      const span = curr.t - prev.t;
      const alpha = span > EPS ? (t - prev.t) / span : 0;
      return {
        t,
        pos: {
          x: prev.pos.x + alpha * (curr.pos.x - prev.pos.x),
          y: prev.pos.y + alpha * (curr.pos.y - prev.pos.y),
        },
        vel: {
          x: prev.vel.x + alpha * (curr.vel.x - prev.vel.x),
          y: prev.vel.y + alpha * (curr.vel.y - prev.vel.y),
        },
        acc: {
          x: prev.acc.x + alpha * (curr.acc.x - prev.acc.x),
          y: prev.acc.y + alpha * (curr.acc.y - prev.acc.y),
        },
        speed: prev.speed + alpha * (curr.speed - prev.speed),
        cumulativeDistance:
          prev.cumulativeDistance +
          alpha * (curr.cumulativeDistance - prev.cumulativeDistance),
        cumulativeDisplacement: {
          x:
            prev.cumulativeDisplacement.x +
            alpha * (curr.cumulativeDisplacement.x - prev.cumulativeDisplacement.x),
          y:
            prev.cumulativeDisplacement.y +
            alpha * (curr.cumulativeDisplacement.y - prev.cumulativeDisplacement.y),
        },
        phaseIndex: prev.phaseIndex,
        alignment: prev.alignment,
      };
    }
  }

  return last;
}

/**
 * Resolves the active frame: defaults to 'ground' when detectedFrame is null
 * or not present in availableFrames.
 */
export function resolveFrameInfo(
  detectedFrame: FrameId | null,
  availableFrames: FrameId[],
  activeOverride?: FrameId,
  observerOutputs: Record<FrameId, SolverOutput> = {}
): FrameInfo {
  const uniqueFrames: FrameId[] = ['ground', ...availableFrames.filter((f) => f !== 'ground')];
  const isFallback = detectedFrame === null || !uniqueFrames.includes(detectedFrame);

  let activeFrame: FrameId = 'ground';
  if (activeOverride && uniqueFrames.includes(activeOverride)) {
    activeFrame = activeOverride;
  } else if (!isFallback && detectedFrame) {
    activeFrame = detectedFrame;
  }

  const obsOutput = activeFrame !== 'ground' ? observerOutputs[activeFrame] : undefined;
  const isNonInertial = obsOutput
    ? obsOutput.samples.some((s) => norm(s.acc) > EPS)
    : false;

  return {
    detectedFrame,
    activeFrame,
    isFallback,
    availableFrames: uniqueFrames,
    isNonInertial,
  };
}

/**
 * Applies a Galilean shift from ground frame to the observer's frame
 * without re-solving the primary body's equations.
 */
export function transformSolverOutputToFrame(
  primaryOutput: SolverOutput,
  frameInfo: FrameInfo,
  observerOutputs: Record<FrameId, SolverOutput> = {}
): SolverOutput {
  if (frameInfo.activeFrame === 'ground') {
    return primaryOutput;
  }

  const obsOutput = observerOutputs[frameInfo.activeFrame];
  if (!obsOutput) {
    return primaryOutput;
  }

  const originPos = primaryOutput.samples[0]?.pos ?? { x: 0, y: 0 };
  const obsOrigin = interpolateSample(obsOutput.samples, 0).pos;
  const relOrigin: Vec2 = {
    x: originPos.x - obsOrigin.x,
    y: originPos.y - obsOrigin.y,
  };

  let cumDistance = 0;
  let prevPos: Vec2 = { ...relOrigin };

  const shiftedSamples: MotionSample[] = primaryOutput.samples.map((s, idx) => {
    const obs = interpolateSample(obsOutput.samples, s.t);
    const relPos: Vec2 = { x: s.pos.x - obs.pos.x, y: s.pos.y - obs.pos.y };
    const relVel: Vec2 = { x: s.vel.x - obs.vel.x, y: s.vel.y - obs.vel.y };
    const relAcc: Vec2 = { x: s.acc.x - obs.acc.x, y: s.acc.y - obs.acc.y };

    if (idx > 0) {
      cumDistance += Math.hypot(relPos.x - prevPos.x, relPos.y - prevPos.y);
      prevPos = relPos;
    }

    return {
      t: s.t,
      pos: relPos,
      vel: relVel,
      acc: relAcc,
      speed: norm(relVel),
      cumulativeDistance: cumDistance,
      cumulativeDisplacement: {
        x: relPos.x - relOrigin.x,
        y: relPos.y - relOrigin.y,
      },
      phaseIndex: s.phaseIndex,
      alignment: computeAlignment(relVel, relAcc),
    };
  });

  const last = shiftedSamples[shiftedSamples.length - 1];

  return {
    phases: primaryOutput.phases,
    samples: shiftedSamples,
    events: primaryOutput.events.map((ev) => {
      const obs = interpolateSample(obsOutput.samples, ev.t);
      return {
        ...ev,
        pos: { x: ev.pos.x - obs.pos.x, y: ev.pos.y - obs.pos.y },
      };
    }),
    totals: {
      ...primaryOutput.totals,
      totalDistance: last ? last.cumulativeDistance : primaryOutput.totals.totalDistance,
      totalDisplacement: last
        ? { ...last.cumulativeDisplacement }
        : primaryOutput.totals.totalDisplacement,
      finalVelocity: last ? { ...last.vel } : primaryOutput.totals.finalVelocity,
    },
  };
}