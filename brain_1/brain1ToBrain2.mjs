const RELATIVE_KEYS = ["t", "t1", "t2"];
const LINEAR_ACCEL_KEYS = ["a", "a1", "a2", "a3", "g"];
const LINEAR_TIME_KEYS = ["t", "t1", "t2", "t3"];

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

function resolveMode(brain1Output) {
  const mode = brain1Output?.mode;
  if (mode === "linear_1d" || mode === "projectile_2d" || mode === "relative_2d") {
    return mode;
  }
  if (Array.isArray(brain1Output?.secondaryBodies) && brain1Output.secondaryBodies.length > 0) {
    return "relative_2d";
  }
  if (findParam(brain1Output, ["theta"]) && findParam(brain1Output, ["g"])) {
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

function resolveRelativeDuration(
  brain1Output,
  relVel,
  medVel,
  hasValidDuration,
  rawDuration,
  warnings
) {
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
}) {
  const u = findParam(brain1Output, ["u"])?.value ?? 0;
  const thetaParam = findParam(brain1Output, ["theta"]);
  const rad = toRadians(thetaParam?.value ?? 0, thetaParam?.unit ?? "deg");
  const gParam = findParam(brain1Output, ["g"]);
  const hasCustomGravity = gParam && isFiniteNumber(gParam.value) && Math.abs(gParam.value) > 0;
  const gMag = hasCustomGravity ? Math.abs(gParam.value) : 9.81;

  const v0 = {
    x: u * Math.cos(rad),
    y: u * Math.sin(rad),
  };

  const duration = hasValidDuration ? rawDuration : computeFlightTimeFallback(u, rad, gMag);
  if (!hasValidDuration) {
    warnings.push(
      "No explicit duration in Brain 1; using flight-time fallback for PhaseInput.duration."
    );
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

function buildRelativeInput({
  problemId,
  detectedFrame,
  initialPosition,
  brain1Output,
  options,
  hasValidDuration,
  rawDuration,
  warnings,
}) {
  const rawBodies = Array.isArray(brain1Output?.secondaryBodies)
    ? brain1Output.secondaryBodies
    : [];

  const relBody = rawBodies.find((b) => b?.relativeTo && b.relativeTo !== "ground");
  const medBody = rawBodies.find((b) => b?.relativeTo === "ground");

  if (rawBodies.length === 0) {
    warnings.push("MISSING_SECONDARY_BODIES");
  } else if (rawBodies.length === 1) {
    warnings.push("SINGLE_SECONDARY_BODY_ONLY");
  }

  if (extractCrossingWidth(brain1Output) !== null) {
    warnings.push("RIVER_CROSSING_OUT_OF_V1_SCOPE");
  }

  const relVel = toVec2(relBody?.velocity);
  const medVel = toVec2(medBody?.velocity);

  const duration = resolveRelativeDuration(
    brain1Output,
    relVel,
    medVel,
    hasValidDuration,
    rawDuration,
    warnings
  );

  const primaryVel = {
    x: relVel.x + medVel.x,
    y: relVel.y + medVel.y,
  };

  const secondaryBodies = rawBodies.map((b, idx) => ({
    id: b?.id ?? `body_${idx + 1}`,
    label: b?.name ?? b?.id ?? `Body ${idx + 1}`,
    initialPosition: { x: 0, y: 0 },
    phases: [
      {
        id: "phase_1",
        duration,
        initialVelocity: toVec2(b?.velocity),
        acceleration: { x: 0, y: 0 },
      },
    ],
  }));

  return {
    problemId,
    mode: "relative_2d",
    detectedFrame,
    targets: options.targets ?? ["relative_velocity", "displacement"],
    primaryBody: {
      id: relBody?.id ?? "primary",
      label: relBody?.name ?? options.primaryLabel ?? "Primary Body",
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
}) {
  const phasesInput = Array.isArray(brain1Output?.phases) ? brain1Output.phases : [];

  const mappedPhases = phasesInput.map((p, idx) => {
    const params = Array.isArray(p?.parameters) ? p.parameters : [];
    const uParam =
      params.find((x) => x.key === "u") ?? (idx === 0 ? findParam(brain1Output, ["u"]) : null);
    const aParam = params.find((x) => LINEAR_ACCEL_KEYS.includes(x.key));
    const tParam = params.find((x) => LINEAR_TIME_KEYS.includes(x.key));

    const dur =
      tParam && isFiniteNumber(tParam.value) && tParam.value > 0
        ? tParam.value
        : hasValidDuration
          ? rawDuration
          : 1;

    return {
      id: `phase_${p?.phase ?? idx + 1}`,
      duration: dur,
      ...(uParam && isFiniteNumber(uParam.value)
        ? { initialVelocity: { x: uParam.value, y: 0 } }
        : {}),
      acceleration: {
        x: aParam && isFiniteNumber(aParam.value) ? aParam.value : 0,
        y: 0,
      },
    };
  });

  const fallbackPhase = {
    id: "phase_1",
    duration: hasValidDuration ? rawDuration : 1,
    initialVelocity: { x: findParam(brain1Output, ["u"])?.value ?? 0, y: 0 },
    acceleration: {
      x: findParam(brain1Output, ["a", "a1", "g"])?.value ?? 0,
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
  };

  if (mode === "projectile_2d") return buildProjectileInput(ctx);
  if (mode === "relative_2d") return buildRelativeInput(ctx);
  return buildLinearInput(ctx);
}