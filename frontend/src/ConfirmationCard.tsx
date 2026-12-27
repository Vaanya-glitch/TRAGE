import { useEffect, useMemo, useState } from 'react';

export type ParameterItem = {
  key: string;
  label?: string;
  value: string | number;
  unit?: string;
};

export type PartGroup = {
  partLabel?: string; // e.g., "PART-1", "PART-2"
  title?: string; // optional subtitle like "Part A - Before braking"
  params:
    | ParameterItem[]
    | Record<string, { value: string | number; unit?: string } | string | number>;
};

export type ExtractionPayload =
  | ParameterItem[]
  | Record<string, { value: string | number; unit?: string } | string | number>
  | { parts: PartGroup[] }
  | null;

export type CardStatus = 'idle' | 'working' | 'ready';

type NormalizedPart = {
  partLabel: string;
  title?: string;
  items: ParameterItem[];
};

type ConfirmationCardProps = {
  status: CardStatus;
  data: ExtractionPayload;
  errorMessage?: string | null;
  modeNotice?: string | null;
  onConfirm?: (confirmedParts: Record<string, Record<string, string>>) => void;
};

function normalizeParamRecord(
  rawParams:
    | ParameterItem[]
    | Record<string, { value: string | number; unit?: string } | string | number>
    | null
    | undefined
): ParameterItem[] {
  if (!rawParams) return [];

  if (Array.isArray(rawParams)) {
    return rawParams.filter((item) => item && typeof item.key === 'string' && item.key.trim() !== '');
  }

  return Object.entries(rawParams).map(([key, raw]) => {
    if (raw && typeof raw === 'object' && 'value' in raw) {
      return {
        key,
        value: raw.value ?? '',
        unit: raw.unit ?? '',
      };
    }
    return {
      key,
      value: raw ?? '',
      unit: '',
    };
  });
}

function normalizePayload(data: ExtractionPayload): NormalizedPart[] {
  if (!data) return [];

  if (typeof data === 'object' && !Array.isArray(data) && 'parts' in data && Array.isArray(data.parts)) {
    return data.parts
      .filter((part) => part && typeof part === 'object')
      .map((part, idx) => ({
        partLabel: part.partLabel || `PART-${idx + 1}`,
        title: part.title,
        items: normalizeParamRecord(part.params),
      }));
  }

  const singleItems = normalizeParamRecord(
    data as
      | ParameterItem[]
      | Record<string, { value: string | number; unit?: string } | string | number>
  );

  if (singleItems.length === 0) return [];

  return [
    {
      partLabel: 'PART-1',
      items: singleItems,
    },
  ];
}

export function ConfirmationCard({
  status,
  data,
  errorMessage,
  modeNotice,
  onConfirm,
}: ConfirmationCardProps) {
  const parts = useMemo(() => normalizePayload(data), [data]);
  const [activePartIndex, setActivePartIndex] = useState(0);

  // Structure: { "PART-1": { u: "20", theta: "45" }, "PART-2": { ... } }
  const [valuesByPart, setValuesByPart] = useState<
    Record<string, Record<string, string>>
  >({});

  useEffect(() => {
    if (status === 'ready' && parts.length > 0) {
      const initialMap: Record<string, Record<string, string>> = {};
      for (const part of parts) {
        const paramMap: Record<string, string> = {};
        for (const item of part.items) {
          paramMap[item.key] = String(item.value ?? '');
        }
        initialMap[part.partLabel] = paramMap;
      }
      setValuesByPart(initialMap);
      setActivePartIndex(0);
    } else if (status !== 'ready') {
      setValuesByPart({});
      setActivePartIndex(0);
    }
  }, [status, parts]);

  const safeActiveIndex =
    parts.length === 0 ? 0 : Math.min(Math.max(activePartIndex, 0), parts.length - 1);
  const currentPart = parts[safeActiveIndex] ?? null;

  const hasAnyConfirmableValue = useMemo(() => {
    if (parts.length === 0) return false;
    return parts.some((part) =>
      part.items.some((item) => {
        const val = valuesByPart[part.partLabel]?.[item.key] ?? String(item.value ?? '');
        return val.trim() !== '';
      })
    );
  }, [parts, valuesByPart]);

  const handleParamChange = (partLabel: string, paramKey: string, nextVal: string) => {
    setValuesByPart((prev) => ({
      ...prev,
      [partLabel]: {
        ...(prev[partLabel] ?? {}),
        [paramKey]: nextVal,
      },
    }));
  };

  const handlePrev = () => {
    setActivePartIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setActivePartIndex((prev) => Math.min(parts.length - 1, prev + 1));
  };

  const handleConfirm = () => {
    if (!hasAnyConfirmableValue) return;
    onConfirm?.(valuesByPart);
  };

  const showEmptyReadyState = status === 'ready' && (!currentPart || parts.length === 0);

  return (
    <section
      className="flex h-full min-h-[22rem] flex-col rounded-2xl border-2 border-white/40 bg-gradient-to-b from-slate-900 via-slate-900/90 to-[#0b111e] p-5 text-slate-100 shadow-xl"
      aria-label="Confirmation Card"
    >
      {/* Title and helper text, centered */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h3 className="w-full text-center text-2xl font-bold text-slate-100">
          Confirmation Card
        </h3>
      </div>

      {/* Mode notice: shown when the question looks like a different mode than the one chosen */}
      {status === 'ready' && modeNotice && (
        <div className="mt-3 rounded-lg border border-cyan-400/50 bg-cyan-500/10 p-3 text-center text-xs font-semibold text-cyan-200">
          {modeNotice}
        </div>
      )}

      {/* Scrollable middle: the rows and parameters, so the warning stays at the bottom */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      {/* Ready row: PART label on the left, Confirm on the right */}
      {status === 'ready' && currentPart && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-0.5 text-xs font-bold tracking-wider text-cyan-300">
            {currentPart.partLabel}
          </span>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!hasAnyConfirmableValue}
            className="rounded-md bg-cyan-500 px-3 py-1 text-sm font-medium text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Confirm
          </button>
        </div>
      )}

      {/* Error message: shown instead of a blank card when the request fails */}
      {status === 'idle' && errorMessage && (
        <div className="mt-3 rounded-lg border border-amber-400/50 bg-amber-500/10 p-4 text-center text-sm font-semibold text-amber-200">
          {errorMessage}
        </div>
      )}

      {/* Working Indicator */}
      {status === 'working' && (
        <div className="mt-3 flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 p-4 text-lg font-bold tracking-wider text-cyan-300">
          <span className="working-status" role="status" aria-live="polite">
            <span>WORKING</span>
            <span className="working-dots" aria-hidden="true">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </span>
          </span>
        </div>
      )}
      {/* Empty / Ambiguous Ready State Guard */}
      {showEmptyReadyState && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200"
        >
          <p className="font-semibold">No clear motion parameters detected.</p>
          <p className="mt-1 text-xs text-amber-200/80">
            Try rephrasing with explicit values or units (for example, velocity, acceleration, or time), then click Extract &amp; Analyze again.
          </p>
        </div>
      )}

      {/* Ready State: Part Switcher (if multiple parts) + Parameters with Units */}
      {status === 'ready' && currentPart && (
        <div className="mt-3 flex flex-col gap-3">
          {parts.length > 1 && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <button
                type="button"
                onClick={handlePrev}
                disabled={safeActiveIndex === 0}
                className="rounded bg-slate-800 px-2.5 py-1 font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
              >
                Prev
              </button>

              <span className="font-semibold text-cyan-300">
                {currentPart.partLabel} ({safeActiveIndex + 1} / {parts.length})
              </span>

              <button
                type="button"
                onClick={handleNext}
                disabled={safeActiveIndex === parts.length - 1}
                className="rounded bg-slate-800 px-2.5 py-1 font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}

          {currentPart.title && (
            <p className="text-xs text-slate-400">{currentPart.title}</p>
          )}

          {currentPart.items.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-400">
              No parameters in this phase. Switch phases or re-run extraction.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {currentPart.items.map((item) => {
                const currentVal =
                  valuesByPart[currentPart.partLabel]?.[item.key] ??
                  String(item.value ?? '');

                return (
                  <div
                    key={`${currentPart.partLabel}-${item.key}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm"
                  >
                    <span className="font-medium text-slate-200">
                      {item.label || item.key}
                    </span>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={currentVal}
                        onChange={(e) =>
                          handleParamChange(
                            currentPart.partLabel,
                            item.key,
                            e.target.value
                          )
                        }
                        className="w-24 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-right text-slate-100"
                      />
                      {item.unit && (
                        <span className="min-w-10 text-xs text-slate-400">
                          {item.unit}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Warning line, pinned to the bottom of the card */}
      <p className="mt-auto pt-4 text-center">
        <span
          className="inline-block whitespace-nowrap text-[10px] font-semibold italic text-yellow-300"
          style={{ transform: 'skewX(-12deg)' }}
        >
          * CHECK THE VALUES. IF ANYTHING IS WRONG, CHANGE IT.
        </span>
      </p>
    </section>
  );
}