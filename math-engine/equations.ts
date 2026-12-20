import { Motion1DInput,
  Projectile2DInput,
  RelativeMotion1DInput,
  RelativeMotion2DInput,
  Vector2D } from "./input";
import {Motion1DOutput,
  Projectile2DOutput,
  RelativeMotion1DOutput,
  RelativeMotion2DOutput,} from "./output";

export function calculateMotion1D(input: Motion1DInput): Motion1DOutput {
  const x0 = input.x0 ?? 0;
  const a = input.a ?? 0;
  const { v0, t } = input;

  const x = x0 + v0 * t + 0.5 * a * t * t;
  const v = v0 + a * t;
  const displacement = x - x0;

  return { t, x, v, displacement };
}


export function finalVelocityFromDisplacement1D(
  v0: number,
  a: number,
  displacement: number
): number {
  const vSquared = v0 * v0 + 2 * a * displacement;
  if (vSquared < 0) {
   
    return NaN;
  }
  const speed = Math.sqrt(vSquared);
  
  return v0 + a >= 0 ? speed : -speed;
}

export function calculateRelativeMotion1D(
  input: RelativeMotion1DInput
): RelativeMotion1DOutput {
  const x1_0 = input.x1_0 ?? 0;
  const a1 = input.a1 ?? 0;
  const a2 = input.a2 ?? 0;
  const { v1_0, x2_0, v2_0, t } = input;

  const state1 = calculateMotion1D({ x0: x1_0, v0: v1_0, a: a1, t });
  const state2 = calculateMotion1D({ x0: x2_0, v0: v2_0, a: a2, t });

  const separation = state2.x - state1.x;
  const relativeVelocity = state2.v - state1.v;

  
  let meetingTime: number | null = null;
  if (a1 === 0 && a2 === 0) {
    const dv0 = v2_0 - v1_0;
    const dx0 = x2_0 - x1_0;
    if (dx0 === 0) {
      meetingTime = 0;
    } else if (dv0 !== 0) {
      const candidateT = -dx0 / dv0;
      if (candidateT > 0) {
        meetingTime = candidateT;
      }
    }
  }

  return {
    t,
    x1: state1.x,
    v1: state1.v,
    x2: state2.x,
    v2: state2.v,
    separation,
    relativeVelocity,
    meetingTime,
  };
}

export function calculateProjectile2D(
  input: Projectile2DInput
): Projectile2DOutput {
  const x0 = input.x0 ?? 0;
  const y0 = input.y0 ?? 0;
  const g = input.g ?? 9.8;
  const { v0, angleDeg, t } = input;

  const rad = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);

  const x = x0 + vx0 * t;
  const y = y0 + vy0 * t - 0.5 * g * t * t;

  const vx = vx0;
  const vy = vy0 - g * t;
  const speed = Math.hypot(vx, vy);

  return {
    t,
    x,
    y,
    vx,
    vy,
    speed,
  };
}

function toPolarDeg(v: Vector2D): { magnitude: number; angleDeg: number } {
  const magnitude = Math.hypot(v.x, v.y);
  const angleDeg = (Math.atan2(v.y, v.x) * 180) / Math.PI;
  return { magnitude, angleDeg };
}
export function calculateRelativeMotion2D(
  input: RelativeMotion2DInput
): RelativeMotion2DOutput {
  const { vA, vB, t, r0 } = input;

  const sumVector: Vector2D = {
    x: vA.x + vB.x,
    y: vA.y + vB.y,
  };

  const diffVector: Vector2D = {
    x: vA.x - vB.x,
    y: vA.y - vB.y,
  };

  const sumPolar = toPolarDeg(sumVector);
  const diffPolar = toPolarDeg(diffVector);

  const output: RelativeMotion2DOutput = {
    sumVector,
    sumMagnitude: sumPolar.magnitude,
    sumAngleDeg: sumPolar.angleDeg,
    diffVector,
    diffMagnitude: diffPolar.magnitude,
    diffAngleDeg: diffPolar.angleDeg,
  };

  if (t !== undefined) {
    const startX = r0?.x ?? 0;
    const startY = r0?.y ?? 0;
    output.positionAtT = {
      x: startX + sumVector.x * t,
      y: startY + sumVector.y * t,
    };
  }

  return output;
}