export type MotionMode = 'linear_1d' | 'projectile_2d' | 'relative_2d';

export type FrameId = 'ground' | string;

export type AlignmentState = 'align' | 'oppose' | 'zero';

export type DistanceUnit = 'm' | 'km' | 'cm';
export type TimeUnit = 's' | 'min' | 'h';
export type SpeedUnit = 'm/s' | 'km/h' | 'cm/s';

export interface UnitPrefs {
  distance: DistanceUnit;
  time: TimeUnit;
  speed: SpeedUnit;
}

export type TargetMetric =
  | 'displacement'
  | 'total_distance'
  | 'final_velocity'
  | 'max_height'
  | 'time_of_flight'
  | 'range'
  | 'time_to_stop'
  | 'relative_velocity';

export type EventKind =
  | 'turning_point'
  | 'phase_switch'
  | 'apex'
  | 'landing'
  | 'sign_flip';

export interface Vec2 {
  x: number;
  y: number;
}

// ---------- 1. Frame & Observer ----------

export interface FrameInfo {
  detectedFrame: FrameId | null;
  activeFrame: FrameId;
  isFallback: boolean;
  availableFrames: FrameId[];
  isNonInertial: boolean;
}

// ---------- 2. Input Spec (Brain 1 -> Brain 2, SI canonical) ----------

export interface PhaseInput {
  id: string;
  duration: number;
  initialVelocity?: Vec2;
  acceleration: Vec2;
  label?: string;
  colorToken?: string;
}

export interface BodyInput {
  id: string;
  label: string;
  initialPosition: Vec2;
  phases: PhaseInput[];
}

export interface Brain2Input {
  problemId: string;
  mode: MotionMode;
  detectedFrame: FrameId | null;
  primaryBody: BodyInput;
  secondaryBodies?: BodyInput[];
  targets: TargetMetric[];
  displayUnits?: UnitPrefs;
  rawLabel?: string;
}

// ---------- 3. Solver Output (SI canonical) ----------

export interface SolvedPhase {
  id: string;
  index: number;
  tStart: number;
  tEnd: number;
  posStart: Vec2;
  posEnd: Vec2;
  velStart: Vec2;
  velEnd: Vec2;
  acc: Vec2;
  distance: number;
  displacement: Vec2;
  label?: string;
  colorToken?: string;
}

export interface MotionSample {
  t: number;
  pos: Vec2;
  vel: Vec2;
  acc: Vec2;
  speed: number;
  cumulativeDistance: number;
  cumulativeDisplacement: Vec2;
  phaseIndex: number;
  alignment: AlignmentState;
}

export interface KinematicsEvent {
  id: string;
  kind: EventKind;
  t: number;
  pos: Vec2;
  label: string;
}

export interface SolverTotals {
  totalTime: number;
  totalDistance: number;
  totalDisplacement: Vec2;
  finalVelocity: Vec2;
  maxHeight?: number;
  range?: number;
}

export interface SolverOutput {
  phases: SolvedPhase[];
  samples: MotionSample[];
  events: KinematicsEvent[];
  totals: SolverTotals;
}

// ---------- 4. Vector & Scene Spec (Planner -> Canvas) ----------

export interface VectorOverlay {
  id: 'vel' | 'acc' | 'disp' | 'rel_vel';
  origin: 'actor' | 'start';
  vector: Vec2;
  magnitude: number;
  colorToken: string;
  label: string;
}

export interface AxesConfig {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  unit: DistanceUnit;
  signLegend: string;
}

export interface SceneSegment {
  phaseIndex: number;
  tStart: number;
  tEnd: number;
  colorToken: string;
  label?: string;
}

export interface SceneSpec {
  archetype: MotionMode;
  axes: AxesConfig;
  segments: SceneSegment[];
  events: KinematicsEvent[];
  showFrameSwitcher: boolean;
  showVectorInset: boolean;
  highlightedTargets: TargetMetric[];
}

// ---------- 5. Top-Level Contract ----------

export interface Brain2Result {
  problemId: string;
  frameInfo: FrameInfo;
  solverOutput: SolverOutput;
  sceneSpec: SceneSpec;
  displayUnits: UnitPrefs;
  highlightedValues: Partial<Record<TargetMetric, number | Vec2>>;
}
export interface Brain2Input {
  problemId: string;
  mode: MotionMode;
  detectedFrame: FrameId | null;
  primaryBody: BodyInput;
  secondaryBodies?: BodyInput[];
  targets: TargetMetric[];
  displayUnits?: UnitPrefs;
  rawLabel?: string;
  gravity?: number;
}