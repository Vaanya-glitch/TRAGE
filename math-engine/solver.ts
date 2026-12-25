import type {
  AlignmentState,
  BodyInput,
  KinematicsEvent,
  MotionSample,
  SolvedPhase,
  SolverOutput,
  Vec2,
} from './types';

const EPS = 1e-9;
const DEFAULT_GRAVITY = 9.81;

function resolveGravity(gravity?: number): number {
  if (typeof gravity === 'number' && Number.isFinite(gravity) && gravity > 0) {
    return gravity;
  }
  return DEFAULT_GRAVITY;
}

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

function integrate1DSubInterval(
  u: number,
  a: number,
  dt: number,
  xStart: number,
  tStart: number,
  phaseIndex: number,
  sampleStep: number,
  cumDistanceStart: number,
  originPos: Vec2,
  events: KinematicsEvent[],
  samples: MotionSample[],
  phaseId: string
): { xEnd: number; vEnd: number; dist: number; cumDist: number } {
  const isZeroAcc = Math.abs(a) < EPS;
  const disp = isZeroAcc ? u * dt : u * dt + 0.5 * a * dt * dt;
  const vEnd = u + a * dt;
  const xEnd = xStart + disp;
  const dist = Math.abs(disp);

  const steps = Math.max(1, Math.ceil(dt / sampleStep));
  let prevX = xStart;
  let cumDist = cumDistanceStart;

  for (let i = 1; i <= steps; i++) {
    const frac = i / steps;
    const tau = dt * frac;
    const t = tStart + tau;
    const x = isZeroAcc
      ? xStart + u * tau
      : xStart + u * tau + 0.5 * a * tau * tau;
    const v = u + a * tau;
    const vel: Vec2 = { x: v, y: 0 };
    const acc: Vec2 = { x: a, y: 0 };

    cumDist += Math.abs(x - prevX);
    prevX = x;

    samples.push({
      t,
      pos: { x, y: 0 },
      vel,
      acc,
      speed: Math.abs(v),
      cumulativeDistance: cumDist,
      cumulativeDisplacement: { x: x - originPos.x, y: 0 },
      phaseIndex,
      alignment: computeAlignment(vel, acc),
    });
  }

  if (!isZeroAcc && u * vEnd < -EPS) {
    const tTurnLocal = -u / a;
    if (tTurnLocal > EPS && tTurnLocal < dt - EPS) {
      const xTurn = xStart + u * tTurnLocal + 0.5 * a * tTurnLocal * tTurnLocal;
      events.push({
        id: `turn_${phaseId}_${(tStart + tTurnLocal).toFixed(3)}`,
        kind: 'turning_point',
        t: tStart + tTurnLocal,
        pos: { x: xTurn, y: 0 },
        label: 'Turning point (v = 0)',
      });
    }
  }

  return { xEnd, vEnd, dist, cumDist };
}

export function solveLinear1D(
  body: BodyInput,
  sampleStep = 0.05
): SolverOutput {
  const phases: SolvedPhase[] = [];
  const samples: MotionSample[] = [];
  const events: KinematicsEvent[] = [];

  const originPos: Vec2 = { x: body.initialPosition.x, y: 0 };
  let tCursor = 0;
  let xCursor = body.initialPosition.x;
  let vCursor = body.phases[0]?.initialVelocity?.x ?? 0;
  let cumDistance = 0;

  samples.push({
    t: 0,
    pos: { x: xCursor, y: 0 },
    vel: { x: vCursor, y: 0 },
    acc: { x: body.phases[0]?.acceleration.x ?? 0, y: 0 },
    speed: Math.abs(vCursor),
    cumulativeDistance: 0,
    cumulativeDisplacement: { x: 0, y: 0 },
    phaseIndex: 0,
    alignment: computeAlignment(
      { x: vCursor, y: 0 },
      { x: body.phases[0]?.acceleration.x ?? 0, y: 0 }
    ),
  });

  body.phases.forEach((phase, idx) => {
    const dt = Math.max(0, phase.duration);
    const a = phase.acceleration.x;
    const u = phase.initialVelocity?.x ?? vCursor;

    const tStart = tCursor;
    const xStart = xCursor;
    const vStart = u;

    if (idx > 0) {
      events.push({
        id: `phase_${phase.id}_${tStart.toFixed(3)}`,
        kind: 'phase_switch',
        t: tStart,
        pos: { x: xStart, y: 0 },
        label: phase.label ?? `Phase ${idx + 1}`,
      });
    }

    let phaseDist = 0;
    let tSub = tStart;
    let xSub = xStart;
    let vSub = vStart;

    const tTurnLocal = Math.abs(a) >= EPS ? -vSub / a : -1;
    const hasTurn = tTurnLocal > EPS && tTurnLocal < dt - EPS;

    if (hasTurn) {
      const r1 = integrate1DSubInterval(
        vSub,
        a,
        tTurnLocal,
        xSub,
        tSub,
        idx,
        sampleStep,
        cumDistance,
        originPos,
        events,
        samples,
        phase.id
      );
      phaseDist += r1.dist;
      cumDistance = r1.cumDist;
      tSub += tTurnLocal;
      xSub = r1.xEnd;
      vSub = r1.vEnd;

      events.push({
        id: `turn_${phase.id}_${tSub.toFixed(3)}`,
        kind: 'turning_point',
        t: tSub,
        pos: { x: xSub, y: 0 },
        label: `Turning point (t = ${tSub.toFixed(2)} s)`,
      });

      const r2 = integrate1DSubInterval(
        vSub,
        a,
        dt - tTurnLocal,
        xSub,
        tSub,
        idx,
        sampleStep,
        cumDistance,
        originPos,
        events,
        samples,
        phase.id
      );
      phaseDist += r2.dist;
      cumDistance = r2.cumDist;
      tSub += dt - tTurnLocal;
      xSub = r2.xEnd;
      vSub = r2.vEnd;
    } else {
      const r = integrate1DSubInterval(
        vSub,
        a,
        dt,
        xSub,
        tSub,
        idx,
        sampleStep,
        cumDistance,
        originPos,
        events,
        samples,
        phase.id
      );
      phaseDist += r.dist;
      cumDistance = r.cumDist;
      tSub += dt;
      xSub = r.xEnd;
      vSub = r.vEnd;
    }

    phases.push({
      id: phase.id,
      index: idx,
      tStart,
      tEnd: tSub,
      posStart: { x: xStart, y: 0 },
      posEnd: { x: xSub, y: 0 },
      velStart: { x: vStart, y: 0 },
      velEnd: { x: vSub, y: 0 },
      acc: { x: a, y: 0 },
      distance: phaseDist,
      displacement: { x: xSub - xStart, y: 0 },
      label: phase.label,
      colorToken: phase.colorToken,
    });

    tCursor = tSub;
    xCursor = xSub;
    vCursor = vSub;
  });

  const lastSample = samples[samples.length - 1];

  return {
    phases,
    samples,
    events,
    totals: {
      totalTime: tCursor,
      totalDistance: lastSample ? lastSample.cumulativeDistance : cumDistance,
      totalDisplacement: { x: xCursor - originPos.x, y: 0 },
      finalVelocity: { x: vCursor, y: 0 },
    },
  };
}

export function solveMotion2D(
  body: BodyInput,
  sampleStep = 0.05
): SolverOutput {
  const phases: SolvedPhase[] = [];
  const samples: MotionSample[] = [];
  const events: KinematicsEvent[] = [];

  const originPos: Vec2 = { ...body.initialPosition };
  let tCursor = 0;
  let posCursor: Vec2 = { ...originPos };
  let velCursor: Vec2 = {
    ...(body.phases[0]?.initialVelocity ?? { x: 0, y: 0 }),
  };
  let cumDistance = 0;

  const firstAcc: Vec2 = {
    ...(body.phases[0]?.acceleration ?? { x: 0, y: 0 }),
  };

  samples.push({
    t: 0,
    pos: { ...posCursor },
    vel: { ...velCursor },
    acc: firstAcc,
    speed: norm(velCursor),
    cumulativeDistance: 0,
    cumulativeDisplacement: { x: 0, y: 0 },
    phaseIndex: 0,
    alignment: computeAlignment(velCursor, firstAcc),
  });

  body.phases.forEach((phase, idx) => {
    const dt = Math.max(0, phase.duration);
    const acc: Vec2 = { ...phase.acceleration };
    const u: Vec2 = phase.initialVelocity
      ? { ...phase.initialVelocity }
      : { ...velCursor };

    const tStart = tCursor;
    const posStart = { ...posCursor };
    const velStart = { ...u };

    if (idx > 0) {
      events.push({
        id: `phase_${phase.id}_${tStart.toFixed(3)}`,
        kind: 'phase_switch',
        t: tStart,
        pos: { ...posStart },
        label: phase.label ?? `Phase ${idx + 1}`,
      });
    }

    const step = Math.max(1e-4, sampleStep);
    const steps = dt > 0 ? Math.max(1, Math.ceil(dt / step)) : 0;
    let prevPos = { ...posStart };
    let phaseDist = 0;

    for (let i = 1; i <= steps; i++) {
      const localT = i === steps ? dt : (i / steps) * dt;
      const t = tStart + localT;
      const pos: Vec2 = {
        x: posStart.x + u.x * localT + 0.5 * acc.x * localT * localT,
        y: posStart.y + u.y * localT + 0.5 * acc.y * localT * localT,
      };
      const vel: Vec2 = {
        x: u.x + acc.x * localT,
        y: u.y + acc.y * localT,
      };

      const segDist = Math.hypot(pos.x - prevPos.x, pos.y - prevPos.y);
      phaseDist += segDist;
      cumDistance += segDist;
      prevPos = { ...pos };

      samples.push({
        t,
        pos,
        vel,
        acc,
        speed: norm(vel),
        cumulativeDistance: cumDistance,
        cumulativeDisplacement: {
          x: pos.x - originPos.x,
          y: pos.y - originPos.y,
        },
        phaseIndex: idx,
        alignment: computeAlignment(vel, acc),
      });
    }

    const posEnd: Vec2 = {
      x: posStart.x + u.x * dt + 0.5 * acc.x * dt * dt,
      y: posStart.y + u.y * dt + 0.5 * acc.y * dt * dt,
    };
    const velEnd: Vec2 = {
      x: u.x + acc.x * dt,
      y: u.y + acc.y * dt,
    };

    phases.push({
      id: phase.id,
      index: idx,
      tStart,
      tEnd: tStart + dt,
      posStart,
      posEnd,
      velStart,
      velEnd,
      acc,
      distance: phaseDist,
      displacement: {
        x: posEnd.x - posStart.x,
        y: posEnd.y - posStart.y,
      },
      label: phase.label,
      colorToken: phase.colorToken,
    });

    tCursor = tStart + dt;
    posCursor = posEnd;
    velCursor = velEnd;
  });

  const lastSample = samples[samples.length - 1];

  return {
    phases,
    samples,
    events,
    totals: {
      totalTime: tCursor,
      totalDistance: lastSample ? lastSample.cumulativeDistance : cumDistance,
      totalDisplacement: {
        x: posCursor.x - originPos.x,
        y: posCursor.y - originPos.y,
      },
      finalVelocity: { ...velCursor },
    },
  };
}

export function solveProjectile2D(
  body: BodyInput,
  gravity = DEFAULT_GRAVITY,
  sampleStep = 0.05
): SolverOutput {
  const g = resolveGravity(gravity);
  const firstPhase = body.phases[0];
  const uVec: Vec2 = firstPhase?.initialVelocity ?? { x: 0, y: 0 };
  const acc: Vec2 = {
    x: firstPhase?.acceleration.x ?? 0,
    y: -g,
  };
  const origin: Vec2 = { ...body.initialPosition };

  const tPeak = acc.y < -EPS && uVec.y > EPS ? -uVec.y / acc.y : 0;
  const yPeak =
    tPeak > 0
      ? origin.y + uVec.y * tPeak + 0.5 * acc.y * tPeak * tPeak
      : origin.y;

  // Quadratic solve for y(t) = 0 landing when positive root exists
  let tFlight = Math.max(0, firstPhase?.duration ?? 0);
  if (acc.y < -EPS) {
    const disc = uVec.y * uVec.y - 2 * acc.y * origin.y;
    if (disc >= 0) {
      const sqrtDisc = Math.sqrt(disc);
      const t1 = (-uVec.y + sqrtDisc) / acc.y;
      const t2 = (-uVec.y - sqrtDisc) / acc.y;
      const positiveRoots = [t1, t2].filter((t) => t > EPS);
      if (positiveRoots.length > 0) {
        tFlight = Math.max(...positiveRoots);
      }
    }
  }

  const samples: MotionSample[] = [];
  const events: KinematicsEvent[] = [];
  const steps = Math.max(1, Math.ceil(tFlight / sampleStep));

  let prevPos = { ...origin };
  let cumDistance = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i === steps ? tFlight : (i / steps) * tFlight;
    const x = origin.x + uVec.x * t + 0.5 * acc.x * t * t;
    const y = Math.max(0, origin.y + uVec.y * t + 0.5 * acc.y * t * t);
    const vx = uVec.x + acc.x * t;
    const vy = uVec.y + acc.y * t;

    if (i > 0) {
      cumDistance += Math.hypot(x - prevPos.x, y - prevPos.y);
      prevPos = { x, y };
    }

    const vel: Vec2 = { x: vx, y: vy };
    samples.push({
      t,
      pos: { x, y },
      vel,
      acc,
      speed: norm(vel),
      cumulativeDistance: cumDistance,
      cumulativeDisplacement: { x: x - origin.x, y: y - origin.y },
      phaseIndex: 0,
      alignment: computeAlignment(vel, acc),
    });
  }

  if (tPeak > EPS && tPeak < tFlight - EPS) {
    events.push({
      id: `apex_${tPeak.toFixed(3)}`,
      kind: 'apex',
      t: tPeak,
      pos: {
        x: origin.x + uVec.x * tPeak + 0.5 * acc.x * tPeak * tPeak,
        y: yPeak,
      },
      label: `Apex (y_max = ${yPeak.toFixed(2)} m)`,
    });
  }

  const endSample = samples[samples.length - 1];
  events.push({
    id: `land_${tFlight.toFixed(3)}`,
    kind: 'landing',
    t: tFlight,
    pos: { ...endSample.pos },
    label: 'Landing',
  });

  const phase: SolvedPhase = {
    id: firstPhase?.id ?? 'projectile_0',
    index: 0,
    tStart: 0,
    tEnd: tFlight,
    posStart: origin,
    posEnd: { ...endSample.pos },
    velStart: uVec,
    velEnd: { ...endSample.vel },
    acc,
    distance: cumDistance,
    displacement: {
      x: endSample.pos.x - origin.x,
      y: endSample.pos.y - origin.y,
    },
    label: firstPhase?.label ?? 'Projectile',
    colorToken: firstPhase?.colorToken,
  };

  return {
    phases: [phase],
    samples,
    events,
    totals: {
      totalTime: tFlight,
      totalDistance: cumDistance,
      totalDisplacement: phase.displacement,
      finalVelocity: { ...endSample.vel },
      maxHeight: Math.max(origin.y, yPeak),
      range: Math.abs(endSample.pos.x - origin.x),
    },
  };
}