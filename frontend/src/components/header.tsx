import React from 'react';
import {
  History,
  RotateCcw,
  ArrowRight,
  TrendingUp,
  Waves,
  CloudRain,
} from 'lucide-react';
import type  { ScenarioId } from '../types/layout';

interface HeaderProps {
  activeScenario: ScenarioId;
  onSelectScenario: (scenario: ScenarioId) => void;
  onOpenHistory: () => void;
  onReset: () => void;
}

const SCENARIOS: ScenarioId[] = [
  '1D Motion',
  '2D Projectile',
  'River-Boat',
  'Rain-Man',
];

export const Header: React.FC<HeaderProps> = ({
  activeScenario,
  onSelectScenario,
  onOpenHistory,
  onReset,
}) => {
  return (
    <header className="h-16 border-b border-slate-800/90 bg-[#0d1422] px-5 flex items-center justify-between gap-4">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-400 font-bold">
          T
        </div>
        <div>
          <div className="text-base font-bold tracking-wide text-cyan-400 leading-none">
            TRAGE
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
            Kinematics Visualizer
          </div>
        </div>
      </div>

      {/* Scenario Selector Pills */}
      <nav className="hidden md:flex items-center gap-2">
        {SCENARIOS.map((scenario) => {
          const isActive = activeScenario === scenario;
          return (
            <button
              key={scenario}
              type="button"
              onClick={() => onSelectScenario(scenario)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                isActive
                  ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-400/60'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-slate-800/60'
              }`}
            >
              {scenario === '1D Motion' && <ArrowRight size={13} />}
              {scenario === '2D Projectile' && <TrendingUp size={13} />}
              {scenario === 'River-Boat' && <Waves size={13} />}
              {scenario === 'Rain-Man' && <CloudRain size={13} />}
              <span>{scenario}</span>
            </button>
          );
        })}
      </nav>

      {/* Top Dark Bar: History & Reset */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenHistory}
          className="px-3.5 py-2 rounded-lg bg-[#151e30] hover:bg-slate-800 text-xs font-medium text-slate-200 border border-slate-700/80 flex items-center gap-1.5 transition"
        >
          <History size={14} className="text-slate-400" />
          <span>History</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="px-3.5 py-2 rounded-lg bg-[#151e30] hover:bg-slate-800 text-xs font-medium text-slate-200 border border-slate-700/80 flex items-center gap-1.5 transition"
        >
          <RotateCcw size={14} className="text-slate-400" />
          <span>Reset</span>
        </button>
      </div>
    </header>
  );
};