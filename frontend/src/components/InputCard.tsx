import type React from 'react';
import { Sparkles, Trash2 } from 'lucide-react';

interface InputCardProps {
  problemText: string;
  onProblemTextChange: (val: string) => void;
  onExtractAndAnalyze: () => void;
  onClear: () => void;
}

export const InputCard: React.FC<InputCardProps> = ({
  problemText,
  onProblemTextChange,
  onExtractAndAnalyze,
  onClear,
}) => {
  return (
    <section className="rounded-2xl bg-[#111929] border-2 border-white/40 p-5 flex flex-col gap-4">
      <h2 className="text-2xl font-bold text-center text-slate-100">Question Input</h2>

      <div className="flex flex-col gap-1.5">
        <textarea
          value={problemText}
          onChange={(e) => onProblemTextChange(e.target.value)}
          rows={4}
          placeholder="Enter or paste one kinematics question, e.g. a 1-D motion, a projectile, or the velocity of one body relative to another..."
          className="w-full rounded-xl bg-[#0b111e] border border-slate-800 focus:border-cyan-400/60 focus:outline-none p-3.5 text-sm text-slate-100 placeholder:text-slate-500"
        />
        <p className="text-[11px] text-slate-400 text-center">Enter only one question at a time</p>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onExtractAndAnalyze}
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
        >
          <Sparkles size={14} />
          <span>Extract &amp; Analyze</span>
        </button>

        <button
          type="button"
          onClick={onClear}
          className="px-3.5 py-2 rounded-xl bg-[#151e30] hover:bg-slate-800 text-slate-300 border border-slate-700/80 text-xs font-medium flex items-center gap-1.5 transition"
        >
          <Trash2 size={14} className="text-slate-400" />
          <span>Clear</span>
        </button>
      </div>
    </section>
  );
};