export interface Motion1DOutput {
  t: number;  
  x: number;  
  v: number;  
  displacement: number; 
}
export interface RelativeMotion1DOutput {
  t: number;
  x1: number;
  v1: number;
  x2: number;
  v2: number;
  separation: number; 
  relativeVelocity: number;
  meetingTime: number | null; 
}
export interface Projectile2DOutput {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
}
import { Vector2D } from "./input";
export interface RelativeMotion2DOutput {
 
  sumVector: Vector2D;
  sumMagnitude: number;
  sumAngleDeg: number;

 
  diffVector: Vector2D;
  diffMagnitude: number;
  diffAngleDeg: number;

  
  positionAtT?: Vector2D;
}