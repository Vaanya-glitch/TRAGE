import type { ExtractionPayload, ParameterItem, PartGroup } from './ConfirmationCard';

type Brain1Parameter = {
  key: string;
  label?: string;
  value: string | number;
  unit?: string;
};

type Brain1Phase = {
  phase: number;
  parameters: Brain1Parameter[];
};

type Brain1Body = {
  id: string;
  name?: string;
  relativeTo?: string;
  velocity?: { x?: number | string; y?: number | string };
};

type Brain1Target = {
  body: string;
  relativeTo: string;
};

export type Brain1Response = {
  phases?: Brain1Phase[];
  secondaryBodies?: Brain1Body[];
  target?: Brain1Target | null;
  crossingDistance_m?: number | string | null;
  inferredItems?: Array<{
    phase: number;
    key: string;
    label?: string;
    value: string | number;
    unit: string;
    clue: string;
  }>;
};

type MapperOptions = {
  problemText?: string;
};

function isExplicitZeroTime(text: string): boolean {
  return /\b0\s*(s|sec|secs|seconds|min|mins|minutes)\b/i.test(text);
}

function hasExplicitIndexedVelocity(text: string): boolean {
  return /\bv\s*[_-]?\d+\b/i.test(text);
}

function isBrakingWithNumericDecel(text: string): boolean {
  return /(decelerat|retard|brak|slow(s|ing)?\s+down).{0,40}\b\d+(\.\d+)?\s*m\/s\^?2\b/i.test(text);
}

function toFiniteNumber(val: string | number): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const trimmed = val.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapRelativeMotion(brain1Result: Brain1Response): ExtractionPayload | null {
  const bodies = brain1Result.secondaryBodies ?? [];
  if (bodies.length === 0) return null;

  // Turn a body id into the name the user wrote (e.g. "carB" -> "Car B").
  const nameOf = (id?: string | null): string => {
    if (!id) return 'ground';
    const body = bodies.find((b) => b.id === id);
    return (body?.name ?? id).trim();
  };

  const vals = bodies.map((b) => ({
    body: b,
    vx: toFiniteNumber(b.velocity?.x ?? 0) ?? 0,
    vy: toFiniteNumber(b.velocity?.y ?? 0) ?? 0,
  }));
  const is2D = vals.some((v) => v.vy !== 0);

  const params: ParameterItem[] = [];
  for (const { body, vx, vy } of vals) {
    const name = nameOf(body.id);
    const ref = nameOf(body.relativeTo);

    if (is2D) {
      // Always show both components, so a zero component is visible too.
      params.push({
        key: `vx_${body.id}`,
        label: `${name}: east–west, relative to ${ref}`,
        value: vx,
        unit: 'm/s',
      });
      params.push({
        key: `vy_${body.id}`,
        label: `${name}: north–south, relative to ${ref}`,
        value: vy,
        unit: 'm/s',
      });
    } else {
      params.push({
        key: `vx_${body.id}`,
        label: `${name}: velocity, relative to ${ref}`,
        value: vx,
        unit: 'm/s',
      });
    }
  }

  const target = brain1Result.target;
  const questionText = target
    ? `Find ${nameOf(target.body)} relative to ${nameOf(target.relativeTo)}`
    : 'Relative motion';
  const signNote = is2D ? '  (+ = east / north, − = west / south)' : '';

  return {
    parts: [
      {
        partLabel: 'RELATIVE',
        title: `${questionText}${signNote}`,
        params,
      },
    ],
  };
}

/**
 * Returns a short reason when the question is outside what the system solves
 * for now, or null when it is in scope. Only relative motion is checked here.
 */
export type DetectedMode = 'linear_1d' | 'projectile_2d' | 'relative_2d';

// Which kind of motion Brain 1's answer describes.
export function detectMode(brain1Result: Brain1Response): DetectedMode {
  if ((brain1Result?.secondaryBodies ?? []).length > 0) return 'relative_2d';
  const keys = (brain1Result?.phases ?? []).flatMap((p) => (p.parameters ?? []).map((x) => x.key));
  if (keys.some((k) => k === 'theta' || k === 'g')) return 'projectile_2d';
  return 'linear_1d';
}

export function getOutOfScopeReason(brain1Result: Brain1Response, problemText = ''): string | null {
  const bodies = brain1Result?.secondaryBodies ?? [];
  if (bodies.length === 0) return null; // not a relative-motion answer

  if (brain1Result.crossingDistance_m !== undefined && brain1Result.crossingDistance_m !== null) {
    return 'River crossing questions are not supported yet.';
  }

  const ids = new Set(bodies.map((b) => b.id));
  const target = brain1Result.target;
  if (!target || !ids.has(target.body)) {
    return 'The question must ask for one body relative to another body.';
  }
  // A plain "speed of A" question is not a relative question, even if Brain 1
  // filled in "ground" as the reference. Only accept ground as a reference
  // when the question itself says "relative".
  if (target.relativeTo === 'ground' && !/relative/i.test(problemText)) {
    return 'This question does not ask for a velocity relative to another body. Try the 1-D mode.';
  }
  if (target.relativeTo !== 'ground' && !ids.has(target.relativeTo)) {
    return 'The reference body in the question is not clear.';
  }

  // Each body must reach "ground" through known bodies (no unknown or circular links).
  for (const body of bodies) {
    let current: Brain1Body | undefined = body;
    const seen = new Set<string>();
    while (current && current.relativeTo && current.relativeTo !== 'ground') {
      if (seen.has(current.id)) {
        return 'Two bodies depend on each other, so the motion is not clear.';
      }
      seen.add(current.id);
      current = bodies.find((b) => b.id === current!.relativeTo);
      if (!current) {
        return 'A reference body in the question is not clear.';
      }
    }
  }

  return null;
}

export function mapBrain1ToConfirmationPayload(
  brain1Result: Brain1Response,
  options: MapperOptions = {},
): ExtractionPayload | null {
  if (!brain1Result) return null;

  // Relative motion: Brain 1 returns secondaryBodies + target, not phases.
  if (Array.isArray(brain1Result.secondaryBodies) && brain1Result.secondaryBodies.length > 0) {
    return mapRelativeMotion(brain1Result);
  }

  if (!Array.isArray(brain1Result.phases) || brain1Result.phases.length === 0) {
    return null;
  }

  const problemText = options.problemText ?? '';
  const totalPhases = brain1Result.phases.length;
  const allowZeroTime = isExplicitZeroTime(problemText);
  const keepIndexedV = hasExplicitIndexedVelocity(problemText);
  const flipDecelSign = isBrakingWithNumericDecel(problemText);

  const parts: PartGroup[] = brain1Result.phases.map((phaseObj, idx) => {
    const isLastPhase = idx === totalPhases - 1;
    const seenKeys = new Set<string>();
    const params: ParameterItem[] = [];

    for (const rawParam of phaseObj.parameters ?? []) {
      let key = rawParam.key.trim();
      let label = (rawParam.label ?? key).trim();
      let value: string | number = rawParam.value;
      const unit = rawParam.unit ?? '';

      const numVal = toFiniteNumber(value);
      const isTimeKey = /^t\d*$/i.test(key);
      const isAccelKey = /^a\d*$/i.test(key);
      const isIndexedFinalV = /^v\d+$/i.test(key);

      // 1. Unknown / unstated time ko 0 placeholder se bachao
      if (isTimeKey) {
        if (numVal === null || (numVal === 0 && !allowZeroTime)) {
          continue;
        }
        if (totalPhases >= 2) {
          key = `t${phaseObj.phase}`;
          label = `Time(${key})`;
        }
      }

      // 2. Final phase ke terminal rest velocity (v2/v3 -> v) ko normalize karo
      if (isLastPhase && !keepIndexedV && isIndexedFinalV && numVal === 0) {
        key = 'v';
        label = 'Final Velocity(v)';
      }

      // 3. Explicit retardation/deceleration ka positive magnitude aaye toh sign normalize karo
      if (isAccelKey && numVal !== null && numVal > 0 && flipDecelSign) {
        const hasRestInPhase = (phaseObj.parameters ?? []).some(
          (p) => /^v\d*$/i.test(p.key.trim()) && toFiniteNumber(p.value) === 0,
        );
        if (isLastPhase || hasRestInPhase) {
          value = -numVal;
        }
      }

      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      params.push({
        key,
        label,
        value,
        unit,
      });
    }

    return {
      partLabel: `PHASE-${phaseObj.phase}`,
      params,
    };
  });

  return { parts };
}