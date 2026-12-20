export interface Motion1DInput {
  x0?: number; 
  v0: number; 
  a?: number;  
  t: number;   
}
export interface RelativeMotion1DInput {
  x1_0?: number; 
  v1_0: number; 
  a1?: number;  

  x2_0: number; 
  v2_0: number; 
  a2?: number; 

  t: number;
}
export interface Projectile2DInput {
  x0?: number;  
  y0?: number;  
  v0: number;   
  angleDeg: number; 
  g?: number;     
  t: number; 
}
export interface Vector2D {
  x: number;
  y: number;
}

export interface RelativeMotion2DInput {
 
  vA: Vector2D;
  
  vB: Vector2D;
  
  t?: number;
  
  r0?: Vector2D;
}