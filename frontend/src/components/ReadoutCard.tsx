import type React from 'react';
import type { LayoutReadoutItem, ScenarioId } from '../types/layout';

interface ReadoutCardProps {
  scenario: ScenarioId;
  items: LayoutReadoutItem[];
}

export const ReadoutCard: React.FC<ReadoutCardProps> = ({
  scenario,
  items,
}) => {
  return (
    <section className="rounded-2xl bg-[#111929] border border-slate-800/90 p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Live Math Engine Readout
        </h2>
        <span className="text-[11px] text-slate-400">{scenario}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-[#0b111e] border border-slate-800/90 p-3 flex flex-col justify-between"
          >
            <span className="text-[11px] text-slate-400">{item.label}</span>
            <span className="text-sm font-semibold text-slate-100 mt-1.5 tabular-nums">
              {item.placeholderValue}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
};