import type React from 'react';
import { Sparkles, Trash2, Upload } from 'lucide-react';
import type { InputTab } from '../types/layout';

interface InputCardProps {
  activeTab: InputTab;
  onTabChange: (tab: InputTab) => void;
  problemText: string;
  onProblemTextChange: (val: string) => void;
  onExtractAndAnalyze: () => void;
  onClear: () => void;
}

export const InputCard: React.FC<InputCardProps> = ({
  activeTab,
  onTabChange,
  problemText,
  onProblemTextChange,
  onExtractAndAnalyze,
  onClear,
}) => {
  return (
    <section className="rounded-2xl bg-[#111929] border border-slate-800/90 p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Question Input
        </h2>

        {/* Type/Paste Text vs Upload Photo Tabs */}
        <div className="inline-flex rounded-lg bg-[#0b111e] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => onTabChange('text')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition ${
              activeTab === 'text'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Type / Paste Text
          </button>
          <button
            type="button"
            onClick={() => onTabChange('photo')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition ${
              activeTab === 'photo'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Upload Photo
          </button>
        </div>
      </div>

      {activeTab === 'text' ? (
        <div className="flex flex-col gap-1.5">
          <textarea
            value={problemText}
            onChange={(e) => onProblemTextChange(e.target.value)}
            rows={4}
            placeholder="Enter or paste a 1D motion, projectile, river-boat, or rain-man kinematics problem..."
            className="w-full rounded-xl bg-[#0b111e] border border-slate-800 focus:border-cyan-400/60 focus:outline-none p-3.5 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <p className="text-[11px] text-slate-400">
            Ek time par sirf ek hi question enter karein.
          </p>
        </div>
      ) : (
        <label className="rounded-xl border border-dashed border-slate-700 hover:border-cyan-400/60 bg-[#0b111e] p-6 flex flex-col items-center justify-center cursor-pointer transition">
          <Upload size={22} className="text-cyan-400 mb-2" />
          <span className="text-xs font-medium text-slate-200">
            Click to upload a problem image (layout placeholder)
          </span>
          <span className="text-[11px] text-slate-500 mt-1">
            PNG, JPG supported
          </span>
          <input type="file" accept="image/*" className="hidden" />
        </label>
      )}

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