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

export type Brain1Response = {
  phases: Brain1Phase[];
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

export function mapBrain1ToConfirmationPayload(
  brain1Result: Brain1Response,
  options: MapperOptions = {},
): ExtractionPayload | null {
  if (!brain1Result || !Array.isArray(brain1Result.phases) || brain1Result.phases.length === 0) {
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