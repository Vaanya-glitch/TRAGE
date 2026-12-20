import { calculateRelativeMotion2D } from "./equations";

// 1. River-Boat: Boat heads across (+y = 6 m/s) with a non-zero start position,
//    river flows right (+x = 2.5 m/s), t = 4s
//    Ground velocity = (2.5, 6), speed = hypot(2.5, 6) = 6.5 m/s
//    Position at t = 4s: (10 + 10, 0 + 24) = (20, 24)
console.log(
  "2D River-Boat (angled drift + start offset):",
  calculateRelativeMotion2D({
    vA: { x: 0, y: 6 },
    vB: { x: 2.5, y: 0 },
    r0: { x: 10, y: 0 },
    t: 4,
  })
);

// 2. River-Boat (upstream/angled heading): Boat aims slightly left (-x = -2, +y = 5)
//    against a rightward river (+x = 2, y = 0)
//    Ground velocity = (0, 5) -> nearly straight across!
console.log(
  "2D River-Boat (aiming into current):",
  calculateRelativeMotion2D({
    vA: { x: -2, y: 5 },
    vB: { x: 2, y: 0 },
    t: 6,
  })
);

// 3. Rain-Man (wind-driven rain): Rain falls at (-3, -12) m/s relative to ground,
//    man walks right at (5, 0) m/s relative to ground
//    v_rain_wrt_man = (-3 - 5, -12 - 0) = (-8, -12) m/s
console.log(
  "2D Rain-Man (windy rain + walking):",
  calculateRelativeMotion2D({
    vA: { x: -3, y: -12 },
    vB: { x: 5, y: 0 },
  })
);