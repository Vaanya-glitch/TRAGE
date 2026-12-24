import {
  createBrain2Session,
  runBrain2,
  switchBrain2Frame,
  type Brain2Input,
  type Vec2,
} from './index';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
}

function assertNear(actual: number, expected: number, label: string, eps = 1e-4): void {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`FAIL (${label}): expected ~${expected}, got ${actual}`);
  }
}

function assertVecNear(actual: Vec2, expected: Vec2, label: string, eps = 1e-4): void {
  assertNear(actual.x, expected.x, `${label}.x`, eps);
  assertNear(actual.y, expected.y, `${label}.y`, eps);
}

// 1. 1-D U-turn: v0 = 10 m/s, a = -5 m/s^2, t = 4s -> stops at 2s, returns to 0, distance = 20m
const uTurnInput: Brain2Input = {
  problemId: '1d-uturn',
  mode: 'linear_1d',
  detectedFrame: 'ground',
  targets: ['total_distance', 'displacement', 'time_to_stop', 'final_velocity'],
  primaryBody: {
    id: 'car',
    label: 'Car',
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: 'brake_reverse',
        duration: 4,
        initialVelocity: { x: 10, y: 0 },
        acceleration: { x: -5, y: 0 },
      },
    ],
  },
};

const uTurnResult = runBrain2(uTurnInput);
assertNear(uTurnResult.solverOutput.totals.totalDistance, 20, '1d-uturn totalDistance');
assertVecNear(
  uTurnResult.solverOutput.totals.totalDisplacement,
  { x: 0, y: 0 },
  '1d-uturn displacement'
);
assert(
  uTurnResult.solverOutput.events.some((e) => e.kind === 'turning_point'),
  '1d-uturn should include turning_point'
);
assert(!uTurnResult.sceneSpec.showFrameSwitcher, '1d-uturn should hide frame switcher');

// 2. 2-D Projectile: apex, landing, range, vector inset
const projectileInput: Brain2Input = {
  problemId: 'proj-2d',
  mode: 'projectile_2d',
  detectedFrame: 'ground',
  targets: ['max_height', 'range', 'time_of_flight'],
  primaryBody: {
    id: 'ball',
    label: 'Ball',
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: 'flight',
        duration: 0,
        initialVelocity: { x: 15, y: 19.62 },
        acceleration: { x: 0, y: -9.81 },
      },
    ],
  },
};

const projectileResult = runBrain2(projectileInput);
assert(
  projectileResult.solverOutput.events.some((e) => e.kind === 'apex'),
  'proj-2d should include apex'
);
assert(
  projectileResult.solverOutput.events.some((e) => e.kind === 'landing'),
  'proj-2d should include landing'
);
assert(projectileResult.sceneSpec.showVectorInset, 'proj-2d should enable vector inset');

// 3. Relative frame switching without re-solving primary body
const relativeFrameInput: Brain2Input = {
  problemId: 'rel-1d',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['relative_velocity'],
  primaryBody: {
    id: 'trainA',
    label: 'Train A',
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: 'cruise',
        duration: 5,
        initialVelocity: { x: 20, y: 0 },
        acceleration: { x: 0, y: 0 },
      },
    ],
  },
  secondaryBodies: [
    {
      id: 'trainB',
      label: 'Train B',
      initialPosition: { x: 0, y: 0 },
      phases: [
        {
          id: 'cruise',
          duration: 5,
          initialVelocity: { x: 12, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
      ],
    },
  ],
};

const relSession = createBrain2Session(relativeFrameInput);
const switchedSession = switchBrain2Frame(relSession, 'trainB');
assert(switchedSession.result.frameInfo.activeFrame === 'trainB', 'activeFrame should be trainB');
assertVecNear(
  switchedSession.result.solverOutput.totals.finalVelocity,
  { x: 8, y: 0 },
  'rel-1d velocity in trainB frame'
);

// 4. River-Boat regressions preserved from legacy test.ts
// 4a. Angled drift + start offset: boat (0, 6), river (2.5, 0), r0 (10, 0), t = 4s -> pos (20, 24)
const riverDriftInput: Brain2Input = {
  problemId: 'river-boat-drift',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['displacement', 'final_velocity'],
  primaryBody: {
    id: 'boat_ground',
    label: 'Boat',
    initialPosition: { x: 10, y: 0 },
    phases: [
      {
        id: 'cross',
        duration: 4,
        initialVelocity: { x: 2.5, y: 6 },
        acceleration: { x: 0, y: 0 },
      },
    ],
  },
};

const riverDriftResult = runBrain2(riverDriftInput, undefined, 0.05);
const lastDriftSample =
  riverDriftResult.solverOutput.samples[riverDriftResult.solverOutput.samples.length - 1];
assertVecNear(lastDriftSample.pos, { x: 20, y: 24 }, 'river-boat drift pos at t=4s');
assertNear(Math.hypot(lastDriftSample.vel.x, lastDriftSample.vel.y), 6.5, 'river-boat speed');

// 4b. Upstream/angled heading: boat (-2, 5), river (2, 0), t = 6s -> ground vel (0, 5), pos (0, 30)
const riverUpstreamInput: Brain2Input = {
  problemId: 'river-boat-upstream',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['displacement', 'final_velocity'],
  primaryBody: {
    id: 'boat_ground',
    label: 'Boat',
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: 'cross',
        duration: 6,
        initialVelocity: { x: 0, y: 5 },
        acceleration: { x: 0, y: 0 },
      },
    ],
  },
};

const riverUpstreamResult = runBrain2(riverUpstreamInput, undefined, 0.05);
const lastUpstreamSample =
  riverUpstreamResult.solverOutput.samples[riverUpstreamResult.solverOutput.samples.length - 1];
assertVecNear(lastUpstreamSample.pos, { x: 0, y: 30 }, 'river-boat upstream pos at t=6s');
assertVecNear(lastUpstreamSample.vel, { x: 0, y: 5 }, 'river-boat upstream vel');
// 5. Multi-phase 1-D: accel (2s, a=3, u=0 -> v=6, dx=6)
//    -> cruise (3s, a=0, u=6 -> v=6, dx=18)
//    -> brake (2s, a=-2, u=6 -> v=2, dx=8)
//    totals: t=7s, dist=32m, disp=(32, 0), finalVel=(2, 0)
const multiPhase1DInput: Brain2Input = {
  problemId: '1d-multiphase',
  mode: 'linear_1d',
  detectedFrame: 'ground',
  targets: ['total_distance', 'displacement', 'final_velocity'],
  primaryBody: {
    id: 'cart',
    label: 'Cart',
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: 'accel',
        duration: 2,
        initialVelocity: { x: 0, y: 0 },
        acceleration: { x: 3, y: 0 },
      },
      {
        id: 'cruise',
        duration: 3,
        initialVelocity: { x: 6, y: 0 },
        acceleration: { x: 0, y: 0 },
      },
      {
        id: 'brake',
        duration: 2,
        initialVelocity: { x: 6, y: 0 },
        acceleration: { x: -2, y: 0 },
      },
    ],
  },
};

const multiPhaseResult = runBrain2(multiPhase1DInput);
assertNear(multiPhaseResult.solverOutput.totals.totalTime, 7, '1d-multiphase totalTime');
assertNear(multiPhaseResult.solverOutput.totals.totalDistance, 32, '1d-multiphase totalDistance');
assertVecNear(
  multiPhaseResult.solverOutput.totals.totalDisplacement,
  { x: 32, y: 0 },
  '1d-multiphase displacement'
);
assertVecNear(
  multiPhaseResult.solverOutput.totals.finalVelocity,
  { x: 2, y: 0 },
  '1d-multiphase finalVelocity'
);
assert(
  multiPhaseResult.solverOutput.events.filter((e) => e.kind === 'phase_switch').length === 2,
  '1d-multiphase should emit 2 phase_switch events'
);

// 6. Relative 2-D with non-zero y offset + constant 2-D acceleration
//    r0 = (4, 10), u = (2, -3), a = (1, 2), t = 2s
//    pos = (4 + 4 + 2, 10 - 6 + 4) = (10, 8), vel = (4, 1)
const rel2DAccelInput: Brain2Input = {
  problemId: 'rel-2d-accel',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['displacement', 'final_velocity'],
  primaryBody: {
    id: 'drone',
    label: 'Drone',
    initialPosition: { x: 4, y: 10 },
    phases: [
      {
        id: 'boost',
        duration: 2,
        initialVelocity: { x: 2, y: -3 },
        acceleration: { x: 1, y: 2 },
      },
    ],
  },
};

const rel2DAccelResult = runBrain2(rel2DAccelInput);
assertVecNear(
  rel2DAccelResult.solverOutput.totals.finalVelocity,
  { x: 4, y: 1 },
  'rel-2d-accel finalVelocity'
);
assertVecNear(
  rel2DAccelResult.solverOutput.totals.totalDisplacement,
  { x: 6, y: -2 },
  'rel-2d-accel displacement'
);
const lastRel2DSample =
  rel2DAccelResult.solverOutput.samples[rel2DAccelResult.solverOutput.samples.length - 1];
assertVecNear(lastRel2DSample.pos, { x: 10, y: 8 }, 'rel-2d-accel end pos');

// 7. Frame-switch position + velocity check with secondary body offset
//    A: x0=10, v=20, t=4 -> x=90, v=20
//    B: x0=30, v=5,  t=4 -> x=50, v=5
//    A relative to B: pos=(40, 0), vel=(15, 0)
const frameOffsetInput: Brain2Input = {
  problemId: 'rel-frame-offset',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['relative_velocity', 'displacement'],
  primaryBody: {
    id: 'carA',
    label: 'Car A',
    initialPosition: { x: 10, y: 0 },
    phases: [
      {
        id: 'run',
        duration: 4,
        initialVelocity: { x: 20, y: 0 },
        acceleration: { x: 0, y: 0 },
      },
    ],
  },
  secondaryBodies: [
    {
      id: 'carB',
      label: 'Car B',
      initialPosition: { x: 30, y: 0 },
      phases: [
        {
          id: 'run',
          duration: 4,
          initialVelocity: { x: 5, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
      ],
    },
  ],
};

const frameOffsetSession = createBrain2Session(frameOffsetInput);
const frameOffsetSwitched = switchBrain2Frame(frameOffsetSession, 'carB');
const lastFrameSample =
  frameOffsetSwitched.result.solverOutput.samples[
    frameOffsetSwitched.result.solverOutput.samples.length - 1
  ];
assertVecNear(lastFrameSample.pos, { x: 40, y: 0 }, 'frame-offset pos in carB frame');
assertVecNear(
  frameOffsetSwitched.result.solverOutput.totals.finalVelocity,
  { x: 15, y: 0 },
  'frame-offset vel in carB frame'
);

// 8. Edge cases: zero-duration phase + zero acceleration drift
const zeroDurationInput: Brain2Input = {
  problemId: 'edge-zero-dt',
  mode: 'relative_2d',
  detectedFrame: 'ground',
  targets: ['final_velocity'],
  primaryBody: {
    id: 'p',
    label: 'Particle',
    initialPosition: { x: 5, y: 5 },
    phases: [
      {
        id: 'instant',
        duration: 0,
        initialVelocity: { x: 3, y: 4 },
        acceleration: { x: 0, y: 0 },
      },
    ],
  },
};

const zeroDurationResult = runBrain2(zeroDurationInput);
assertNear(zeroDurationResult.solverOutput.totals.totalTime, 0, 'edge-zero-dt totalTime');
assertNear(zeroDurationResult.solverOutput.totals.totalDistance, 0, 'edge-zero-dt totalDistance');
assertVecNear(
  zeroDurationResult.solverOutput.totals.finalVelocity,
  { x: 3, y: 4 },
  'edge-zero-dt finalVelocity'
);

console.log('ALL BRAIN 2 SMOKE & REGRESSION TESTS PASSED');