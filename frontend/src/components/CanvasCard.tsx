import type React from 'react';
import { Play, Pause } from 'lucide-react';
import type { ScenarioId } from '../types/layout';

interface CanvasCardProps {
  scenario: ScenarioId;
  isPlaying: boolean;
  progress: number; // 0 to 100
  onTogglePlay: () => void;
  onProgressChange: (value: number) => void;
}

export const CanvasCard: React.FC<CanvasCardProps> = ({
  scenario,
  isPlaying,
  progress,
  onTogglePlay,
  onProgressChange,
}) => {
  return (
    <section className="rounded-2xl bg-[#111929] border border-slate-800/90 p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Motion Trajectory Canvas
        </h2>
        <span className="text-[11px] text-slate-400">{scenario}</span>
      </div>

      {/* Visualizer Placeholder Box */}
      <div className="h-64 sm:h-72 rounded-xl bg-[#090f1a] border border-slate-800/90 relative overflow-hidden flex items-center justify-center p-4">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="relative text-center max-w-xs">
          <div className="text-xs font-medium text-slate-300">
            Trajectory Canvas Ready ({scenario})
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Visual path &amp; vectors will render here once connected to the
            math engine
          </p>
        </div>
      </div>

      {/* Timeline & Play Control */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition shrink-0"
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={(e) => onProgressChange(Number(e.target.value))}
          aria-label="Simulation timeline"
          className="w-full accent-cyan-400 cursor-pointer"
        />

        <span className="text-xs text-slate-400 tabular-nums w-11 text-right">
          {progress}%
        </span>
      </div>
    </section>
  );
};