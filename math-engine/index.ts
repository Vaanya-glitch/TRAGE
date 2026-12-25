import {
  resolveFrameInfo,
  transformSolverOutputToFrame,
} from './frameTransform';
import { planScene } from './scenePlanner';
import {
  solveLinear1D,
  solveMotion2D,
  solveProjectile2D,
} from './solver';
import type {
  BodyInput,
  Brain2Input,
  Brain2Result,
  FrameId,
  SolverOutput,
  UnitPrefs,
} from './types';

export * from './types';
export {
  solveLinear1D,
  solveMotion2D,
  solveProjectile2D,
} from './solver';
export {
  resolveFrameInfo,
  transformSolverOutputToFrame,
} from './frameTransform';
export { planScene, extractHighlightedValues } from './scenePlanner';

const DEFAULT_DISPLAY_UNITS: UnitPrefs = {
  distance: 'm',
  time: 's',
  speed: 'm/s',
};

const DEFAULT_GRAVITY = 9.81;

export interface Brain2Session {
  input: Brain2Input;
  primaryOutput: SolverOutput;
  observerOutputs: Record<FrameId, SolverOutput>;
  result: Brain2Result;
}

function solveBodyForMode(
  body: BodyInput,
  mode: Brain2Input['mode'],
  sampleStep = 0.05,
  gravity?: number
): SolverOutput {
  if (mode === 'projectile_2d') {
    const g =
      typeof gravity === 'number' && Number.isFinite(gravity) && gravity > 0
        ? gravity
        : DEFAULT_GRAVITY;
    return solveProjectile2D(body, g, sampleStep);
  }
  if (mode === 'relative_2d') {
    return solveMotion2D(body, sampleStep);
  }
  return solveLinear1D(body, sampleStep);
}

/**
 * Runs the full Brain 2 pipeline once (SI canonical) and builds the
 * initial frame-resolved result + scene spec.
 */
export function createBrain2Session(
  input: Brain2Input,
  activeFrameOverride?: FrameId,
  sampleStep = 0.05
): Brain2Session {
  const primaryOutput = solveBodyForMode(
    input.primaryBody,
    input.mode,
    sampleStep,
    input.gravity
  );

  const observerOutputs: Record<FrameId, SolverOutput> = {};
  const availableFrames: FrameId[] = [];

  for (const body of input.secondaryBodies ?? []) {
    observerOutputs[body.id] = solveBodyForMode(
      body,
      input.mode,
      sampleStep,
      input.gravity
    );
    availableFrames.push(body.id);
  }

  const frameInfo = resolveFrameInfo(
    input.detectedFrame,
    availableFrames,
    activeFrameOverride,
    observerOutputs
  );

  const activeOutput = transformSolverOutputToFrame(
    primaryOutput,
    frameInfo,
    observerOutputs
  );

  const { sceneSpec, highlightedValues } = planScene(
    input,
    activeOutput,
    frameInfo
  );

  const displayUnits: UnitPrefs = {
    ...DEFAULT_DISPLAY_UNITS,
    ...input.displayUnits,
  };

  return {
    input,
    primaryOutput,
    observerOutputs,
    result: {
      problemId: input.problemId,
      frameInfo,
      solverOutput: activeOutput,
      sceneSpec,
      displayUnits,
      highlightedValues,
    },
  };
}

export function runBrain2(
  input: Brain2Input,
  activeFrameOverride?: FrameId,
  sampleStep = 0.05
): Brain2Result {
  return createBrain2Session(input, activeFrameOverride, sampleStep).result;
}

export function switchBrain2Frame(
  session: Brain2Session,
  nextFrame: FrameId
): Brain2Session {
  const availableFrames = Object.keys(session.observerOutputs);
  const frameInfo = resolveFrameInfo(
    session.input.detectedFrame,
    availableFrames,
    nextFrame,
    session.observerOutputs
  );

  const activeOutput = transformSolverOutputToFrame(
    session.primaryOutput,
    frameInfo,
    session.observerOutputs
  );

  const { sceneSpec, highlightedValues } = planScene(
    session.input,
    activeOutput,
    frameInfo
  );

  return {
    ...session,
    result: {
      ...session.result,
      frameInfo,
      solverOutput: activeOutput,
      sceneSpec,
      highlightedValues,
    },
  };
}