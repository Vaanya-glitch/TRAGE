const RELATIVE_KEYS = ["t", "t1", "t2"];
const LINEAR_ACCEL_KEYS = ["a", "a1", "a2", "a3", "g"];
const LINEAR_TIME_KEYS = ["t", "t1", "t2", "t3"];
const DEFAULT_G = 9.81;

// Convention: 1-D motion lives on the x-axis, and +x is UP.
// Gravity is therefore a negative x-acceleration.
// Projectile motion uses +y as UP (solver convention).

const SPEED_TO_MS = {
  "m/s": 1,
  "km/h": 1 / 3.6,
  kmph: 1 / 3.6,
  "ft/s": 0.3048,
  "cm/s": 0.01,
};

function findParam(brain1Output, keys) {
  const phases = Array.isArray(brain1Output?.phases) ? brain1Output.phases : [];
  for (const phase of phases) {
    const params = Array.isArray(phase?.parameters) ? phase.parameters : [];
    for (const key of keys) {
      const hit = params.find((p) => p?.key === key);
      if (hit && Number.isFinite(hit.value)) return hit;
    }
  }
  return null;
}

function isFiniteNumber(val) {
  return typeof val === "number" && Number.isFinite(val);
}

function isVec2(v) {
  return Boolean(v) && isFiniteNumber(v.x) && isFiniteNumber(v.y);
}

function toVec2(v, fallback = { x: 0, y: 0 }) {
  return isVec2(v) ? { x: v.x, y: v.y } : { ...fallback };
}

// Converts a speed parameter to m/s. Returns null if the unit is unknown.
function speedToMs(param) {
  if (!param || !isFiniteNumber(param.value)) return null;
  const unit = String(param.unit ?? "m/s").trim().toLowerCase();
  const factor = SPEED_TO_MS[unit];
  if (factor === undefined) return null;
  return param.value * factor;
}

function resolveMode(brain1Output) {
  const mode = brain1Output?.mode;
  if (mode === "linear_1d" || mode === "projectile_2d" || mode === "relative_2d") {
    return mode;
  }
  if (Array.isArray(brain1Output?.secondaryBodies) && brain1Output.secondaryBodies.length > 0) {
    return "relative_2d";
  }
  // A launch angle means projectile, even when g was not stated (g defaults to 9.81).
  if (findParam(brain1Output, ["theta"])) {
    return "projectile_2d";
  }
  return "linear_1d";
}

function toRadians(value, unit) {
  if (!isFiniteNumber(value)) return 0;
  return unit === "rad" ? value : (value * Math.PI) / 180;
}

function computeFlightTimeFallback(u, rad, gMag) {
  const vy = u * Math.sin(rad);
  if (gMag > 0 && vy > 0) {
    return (2 * vy) / gMag;
  }
  return 1;
}

function extractCrossingWidth(brain1Output) {
  const candidates = [
    brain1Output?.riverWidth,
    brain1Output?.riverWidth_m,
    brain1Output?.crossingDistance,
    brain1Output?.crossingDistance_m,
    brain1Output?.width,
    findParam(brain1Output, ["width", "d", "distance", "riverWidth"])?.value,
  ];

  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return null;
}

function resolveRelativeDuration(brain1Output, relVel, medVel, hasValidDuration, rawDuration, warnings) {
  if (hasValidDuration) return rawDuration;

  const width = extractCrossingWidth(brain1Output);
  const perpSpeed = Math.abs(relVel.y) > 1e-9 ? Math.abs(relVel.y) : Math.abs(medVel.y);

  if (width && perpSpeed > 1e-9) {
    warnings.push("RIVER_CROSSING_OUT_OF_V1_SCOPE");
    warnings.push(
      `Computed relative_2d duration (${width / perpSpeed}s) from crossing width and perpendicular speed.`
    );
    return width / perpSpeed;
  }

  warnings.push("DEFAULT_DURATION_USED");
  warnings.push("No explicit duration in Brain 1; defaulting relative_2d phase duration to 1s.");
  return 1;
}

function buildProjectileInput({
  problemId,
  detectedFrame,
  initialPosition,
  brain1Output,
  options,
  hasValidDuration,
  rawDuration,
  warnings,
  missing,
}) {
  const uParam = findParam(brain1Output, ["u"]);
  const u = speedToMs(uParam) ?? 0;
  if (!uParam) missing.push({ key: "u", label: "Initial Velocity(u)", reason: "not stated; using 0" });
  else if (speedToMs(uParam) === null) missing.push({ key: "u", label: "Initial Velocity(u)", reason: `unknown unit "${uParam.unit}"` });

  const thetaParam = findParam(brain1Output, ["theta"]);
  if (!thetaParam) missing.push({ key: "theta", label: "Angle(theta)", reason: "not stated; using 0 deg" });
  const rad = toRadians(thetaParam?.value ?? 0, thetaParam?.unit ?? "deg");

  const gParam = findParam(brain1Output, ["g"]);
  const hasCustomGravity = gParam && isFiniteNumber(gParam.value) && Math.abs(gParam.value) > 0;
  const gMag = hasCustomGravity ? Math.abs(gParam.value) : DEFAULT_G;
  if (!hasCustomGravity) warnings.push(`Gravity not stated; using ${DEFAULT_G} m/s^2.`);

  const v0 = { x: u * Math.cos(rad), y: u * Math.sin(rad) };

  const duration = hasValidDuration ? rawDuration : computeFlightTimeFallback(u, rad, gMag);
  if (!hasValidDuration) {
    warnings.push("No explicit duration in Brain 1; using flight-time fallback for PhaseInput.duration.");
  }

  return {
    problemId,
    mode: "projectile_2d",
    detectedFrame,
    ...(hasCustomGravity ? { gravity: gMag } : {}),
    targets: options.targets ?? ["max_height", "range", "time_of_flight"],
    primaryBody: {
      id: "primary",
      label: options.primaryLabel ?? "Projectile",
      initialPosition,
      phases: [
        {
          id: "phase_1",
          duration,
          initialVelocity: v0,
          acceleration: { x: 0, y: -gMag },
        },
      ],
    },
    secondaryBodies: [],
    warnings,
  };
}

// Works out every body's velocity relative to GROUND by following the relativeTo chain.
//  - relativeTo "ground": the stated velocity is already a ground velocity.
//  - relativeTo another body X: add X's ground velocity to the stated velocity.
// Anything that cannot be resolved is pushed to `missing` (never silently 0).
function resolveGroundVelocities(rawBodies, missing) {
  const byId = new Map();
  rawBodies.forEach((b, idx) => {
    byId.set(b?.id ?? `body_${idx + 1}`, b);
  });

  const cache = new Map();
  const visiting = new Set();

  const groundOf = (id) => {
    if (cache.has(id)) return cache.get(id);
    const b = byId.get(id);
    if (!b) return null;

    if (visiting.has(id)) {
      missing.push({ key: "relativeTo", label: `relativeTo (${id})`, reason: "circular reference" });
      return null;
    }
    visiting.add(id);

    const label = b.name ?? id;
    const own = isVec2(b.velocity) ? { x: b.velocity.x, y: b.velocity.y } : null;
    if (!own) {
      missing.push({ key: "velocity", label: `velocity (${label})`, reason: "not stated; using 0" });
    }
    const v = own ?? { x: 0, y: 0 };

    let result;
    if (!b.relativeTo) {
      missing.push({ key: "relativeTo", label: `relativeTo (${label})`, reason: "not stated; treated as ground" });
      result = v;
    } else if (b.relativeTo === "ground") {
      result = v;
    } else if (!byId.has(b.relativeTo)) {
      missing.push({
        key: "relativeTo",
        label: `relativeTo (${label})`,
        reason: `reference "${b.relativeTo}" is not one of the bodies`,
      });
      result = null;
    } else {
      const parent = groundOf(b.relativeTo);
      result = parent ? { x: v.x + parent.x, y: v.y + parent.y } : null;
    }

    visiting.delete(id);
    cache.set(id, result);
    return result;
  };

  const out = new Map();
  for (const id of byId.keys()) {
    out.set(id, groundOf(id) ?? { x: 0, y: 0 });
  }
  return out;
}

function buildRelativeInput({
  problemId,
  detectedFrame,
  initialPosition,
  brain1Output,
  options,
  hasValidDuration,
  rawDuration,
  warnings,
  missing,
}) {
  const rawBodies = Array.isArray(brain1Output?.secondaryBodies) ? brain1Output.secondaryBodies : [];
  const bodyIds = rawBodies.map((b, idx) => b?.id ?? `body_${idx + 1}`);

  if (rawBodies.length === 0) {
    warnings.push("MISSING_SECONDARY_BODIES");
    missing.push({ key: "secondaryBodies", label: "Bodies", reason: "no bodies given" });
  } else if (rawBodies.length === 1) {
    warnings.push("SINGLE_SECONDARY_BODY_ONLY");
  }

  if (extractCrossingWidth(brain1Output) !== null) {
    warnings.push("RIVER_CROSSING_OUT_OF_V1_SCOPE");
  }

  const groundVel = resolveGroundVelocities(rawBodies, missing);

  // The question's target: "velocity of <body> relative to <relativeTo>".
  // Chosen by Brain 1 from the question wording, not from list order.
  const target = brain1Output?.target;
  const hasTarget = Boolean(target && typeof target.body === "string" && typeof target.relativeTo === "string");

  let primaryId;
  let refId = null;
  if (hasTarget) {
    primaryId = target.body;
    refId = target.relativeTo;
    if (!bodyIds.includes(primaryId)) {
      missing.push({ key: "target", label: "Target body", reason: `"${primaryId}" is not one of the bodies` });
    }
    if (refId !== "ground" && !bodyIds.includes(refId)) {
      missing.push({ key: "target", label: "Target reference", reason: `"${refId}" is not one of the bodies` });
    }
  } else {
    primaryId = bodyIds[0] ?? "primary";
    missing.push({
      key: "target",
      label: "Target (which body relative to which)",
      reason: "not stated; using the first body with no reference",
    });
  }

  const primaryVel = groundVel.get(primaryId) ?? { x: 0, y: 0 };

  // Brain 2 computes "primary minus frame" when the frame is an observer body.
  // So the frame is the reference body from the target.
  const frame = refId && refId !== "ground" ? refId : detectedFrame;

  const duration = resolveRelativeDuration(
    brain1Output,
    primaryVel,
    { x: 0, y: 0 },
    hasValidDuration,
    rawDuration,
    warnings
  );

  const secondaryBodies = rawBodies.map((b, idx) => {
    const id = bodyIds[idx];
    return {
      id,
      label: b?.name ?? id,
      initialPosition: { x: 0, y: 0 },
      phases: [
        {
          id: "phase_1",
          duration,
          initialVelocity: groundVel.get(id) ?? { x: 0, y: 0 },
          acceleration: { x: 0, y: 0 },
        },
      ],
    };
  });

  const primaryRaw = rawBodies.find((b, idx) => bodyIds[idx] === primaryId);

  return {
    problemId,
    mode: "relative_2d",
    detectedFrame: frame,
    targets: options.targets ?? ["relative_velocity", "displacement"],
    primaryBody: {
      id: primaryId,
      label: primaryRaw?.name ?? primaryId,
      initialPosition,
      phases: [
        {
          id: "phase_1",
          duration,
          initialVelocity: primaryVel,
          acceleration: { x: 0, y: 0 },
        },
      ],
    },
    secondaryBodies,
    warnings,
  };
}

function buildLinearInput({
  problemId,
  detectedFrame,
  initialPosition,
  brain1Output,
  options,
  hasValidDuration,
  rawDuration,
  warnings,
  missing,
}) {
  const phasesInput = Array.isArray(brain1Output?.phases) ? brain1Output.phases : [];

  const mappedPhases = phasesInput.map((p, idx) => {
    const params = Array.isArray(p?.parameters) ? p.parameters : [];
    const uParam = params.find((x) => x.key === "u") ?? (idx === 0 ? findParam(brain1Output, ["u"]) : null);
    const aParam = params.find((x) => LINEAR_ACCEL_KEYS.includes(x.key));
    const tParam = params.find((x) => LINEAR_TIME_KEYS.includes(x.key));

    const uVal = uParam ? speedToMs(uParam) : null;
    if (idx === 0 && uVal === null) {
      missing.push({
        key: "u",
        label: "Initial Velocity(u)",
        reason: uParam ? `unknown unit "${uParam.unit}"` : "not stated; using 0",
      });
    }

    // Gravity is stored as a positive magnitude, so it must act downward (negative x).
    let accelX = 0;
    if (aParam && isFiniteNumber(aParam.value)) {
      accelX = aParam.key === "g" ? -Math.abs(aParam.value) : aParam.value;
    }

    const dur =
      tParam && isFiniteNumber(tParam.value) && tParam.value > 0
        ? tParam.value
        : hasValidDuration
          ? rawDuration
          : 1;
    if (!(tParam && isFiniteNumber(tParam.value) && tParam.value > 0)) {
      missing.push({ key: "t", label: `Time(phase ${idx + 1})`, reason: "not stated; using 1 s" });
    }

    return {
      id: `phase_${p?.phase ?? idx + 1}`,
      duration: dur,
      ...(uVal !== null ? { initialVelocity: { x: uVal, y: 0 } } : {}),
      acceleration: { x: accelX, y: 0 },
    };
  });

  const fallbackU = findParam(brain1Output, ["u"]);
  const fallbackG = findParam(brain1Output, ["g"]);
  const fallbackA = findParam(brain1Output, ["a", "a1"]);
  const fallbackPhase = {
    id: "phase_1",
    duration: hasValidDuration ? rawDuration : 1,
    initialVelocity: { x: speedToMs(fallbackU) ?? 0, y: 0 },
    acceleration: {
      x: fallbackG
        ? -Math.abs(fallbackG.value)
        : fallbackA && isFiniteNumber(fallbackA.value)
          ? fallbackA.value
          : 0,
      y: 0,
    },
  };

  return {
    problemId,
    mode: "linear_1d",
    detectedFrame,
    targets: options.targets ?? ["displacement", "final_velocity"],
    primaryBody: {
      id: "primary",
      label: options.primaryLabel ?? "Body",
      initialPosition,
      phases: mappedPhases.length > 0 ? mappedPhases : [fallbackPhase],
    },
    secondaryBodies: [],
    warnings,
  };
}

export function brain1ToBrain2(brain1Output, options = {}) {
  const problemId = options.problemId ?? brain1Output?.problemId ?? "problem_1";
  const mode = resolveMode(brain1Output);
  const detectedFrame = brain1Output?.detectedFrame ?? "ground";
  const initialPosition = toVec2(brain1Output?.initialPosition, { x: 0, y: 0 });
  const warnings = [];
  // Things Brain 1 did not give us. These are NOT hidden defaults: the caller
  // must show them to the user (Confirmation Card) before trusting the answer.
  const missing = [];

  const timeParam = findParam(brain1Output, RELATIVE_KEYS);
  const rawDuration = timeParam?.value;
  const hasValidDuration = isFiniteNumber(rawDuration) && rawDuration > 0;

  if (rawDuration !== undefined && !hasValidDuration) {
    warnings.push(`Ignored non-positive/invalid duration: ${rawDuration}`);
  }

  const ctx = {
    problemId,
    detectedFrame,
    initialPosition,
    brain1Output,
    options,
    hasValidDuration,
    rawDuration,
    warnings,
    missing,
  };

  const out =
    mode === "projectile_2d"
      ? buildProjectileInput(ctx)
      : mode === "relative_2d"
        ? buildRelativeInput(ctx)
        : buildLinearInput(ctx);

  return { ...out, missing, needsConfirmation: missing.length > 0 };
}