import type React from 'react';
import type { LayoutParamField, ScenarioId } from '../types/layout';

interface ParametersCardProps {
  scenario: ScenarioId;
  fields: LayoutParamField[];
  values: Record<string, string>;
  onChangeValue: (key: string, value: string) => void;
}

export const ParametersCard: React.FC<ParametersCardProps> = ({
  scenario,
  fields,
  values,
  onChangeValue,
}) => {
  return (
    <section className="rounded-2xl bg-[#111929] border border-slate-800/90 p-5 flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            Editable Parameters Confirmation
          </h2>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-400/30">
            {scenario}
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-1">
          Verify and edit values if anything was detected incorrectly
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((field) => (
          <div
            key={field.key}
            className="rounded-xl bg-[#0b111e] border border-slate-800 p-3"
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label
                htmlFor={`param-${field.key}`}
                className="font-medium text-slate-300"
              >
                {field.label}
              </label>
              {field.unit && (
                <span className="text-[11px] text-slate-500">
                  {field.unit}
                </span>
              )}
            </div>
            <input
              id={`param-${field.key}`}
              type="text"
              value={values[field.key] ?? ''}
              onChange={(e) => onChangeValue(field.key, e.target.value)}
              placeholder={field.placeholder}
              className="w-full rounded-lg bg-[#111929] border border-slate-700/80 focus:border-cyan-400/60 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600"
            />
          </div>
        ))}
      </div>
    </section>
  );
};