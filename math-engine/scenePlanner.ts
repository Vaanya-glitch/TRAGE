import type {
  AxesConfig,
  Brain2Input,
  FrameInfo,
  SceneSegment,
  SceneSpec,
  SolverOutput,
  TargetMetric,
  UnitPrefs,
  Vec2,
} from './types';

const DEFAULT_UNITS: UnitPrefs = {
  distance: 'm',
  time: 's',
  speed: 'm/s',
};

const DEFAULT_PHASE_COLORS = [
  'phase_primary',
  'phase_secondary',
  'phase_accent',
  'phase_muted',
];

function computeAxesBounds(solverOutput: SolverOutput, unitPrefs: UnitPrefs): AxesConfig {
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;

  for (const s of solverOutput.samples) {
    if (s.pos.x < minX) minX = s.pos.x;
    if (s.pos.x > maxX) maxX = s.pos.x;
    if (s.pos.y < minY) minY = s.pos.y;
    if (s.pos.y > maxY) maxY = s.pos.y;
  }

  for (const ev of solverOutput.events) {
    if (ev.pos.x < minX) minX = ev.pos.x;
    if (ev.pos.x > maxX) maxX = ev.pos.x;
    if (ev.pos.y < minY) minY = ev.pos.y;
    if (ev.pos.y > maxY) maxY = ev.pos.y;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const padX = spanX * 0.12;
  const padY = solverOutput.phases.length === 1 && Math.abs(maxY - minY) < 1e-6
    ? 1
    : spanY * 0.15;

  const is1D = solverOutput.samples.every((s) => Math.abs(s.pos.y) < 1e-9);

  return {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: is1D ? -1 : minY - padY,
    maxY: is1D ? 1 : maxY + padY,
    unit: unitPrefs.distance,
    signLegend: is1D ? '+x right / -x left' : '+x right, +y up',
  };
}

function buildSegments(solverOutput: SolverOutput): SceneSegment[] {
  return solverOutput.phases.map((phase, idx) => ({
    phaseIndex: phase.index,
    tStart: phase.tStart,
    tEnd: phase.tEnd,
    colorToken: phase.colorToken ?? DEFAULT_PHASE_COLORS[idx % DEFAULT_PHASE_COLORS.length],
    label: phase.label,
  }));
}

export function extractHighlightedValues(
  targets: TargetMetric[],
  solverOutput: SolverOutput,
  frameInfo: FrameInfo
): Partial<Record<TargetMetric, number | Vec2>> {
  const { totals, events } = solverOutput;
  const out: Partial<Record<TargetMetric, number | Vec2>> = {};

  for (const target of targets) {
    switch (target) {
      case 'displacement':
        out.displacement = { ...totals.totalDisplacement };
        break;
      case 'total_distance':
        out.total_distance = totals.totalDistance;
        break;
      case 'final_velocity':
        out.final_velocity = { ...totals.finalVelocity };
        break;
      case 'max_height':
        if (totals.maxHeight !== undefined) {
          out.max_height = totals.maxHeight;
        }
        break;
      case 'time_of_flight':
        out.time_of_flight = totals.totalTime;
        break;
      case 'range':
        if (totals.range !== undefined) {
          out.range = totals.range;
        }
        break;
      case 'time_to_stop': {
        const turnEvent = events.find((e) => e.kind === 'turning_point');
        if (turnEvent) {
          out.time_to_stop = turnEvent.t;
        }
        break;
      }
      case 'relative_velocity':
        if (frameInfo.activeFrame !== 'ground') {
          out.relative_velocity = { ...totals.finalVelocity };
        }
        break;
    }
  }

  return out;
}

export function planScene(
  input: Brain2Input,
  solverOutput: SolverOutput,
  frameInfo: FrameInfo
): {
  sceneSpec: SceneSpec;
  highlightedValues: Partial<Record<TargetMetric, number | Vec2>>;
} {
  const unitPrefs = input.displayUnits ?? DEFAULT_UNITS;
  const hasSecondaryBodies = (input.secondaryBodies?.length ?? 0) > 0;
  const is2DOrRelative = input.mode === 'projectile_2d' || input.mode === 'relative_2d';

  const sceneSpec: SceneSpec = {
    archetype: input.mode,
    axes: computeAxesBounds(solverOutput, unitPrefs),
    segments: buildSegments(solverOutput),
    events: solverOutput.events,
    showFrameSwitcher: hasSecondaryBodies || frameInfo.availableFrames.length > 1,
    showVectorInset: is2DOrRelative,
    highlightedTargets: input.targets,
  };

  const highlightedValues = extractHighlightedValues(
    input.targets,
    solverOutput,
    frameInfo
  );

  return { sceneSpec, highlightedValues };
}