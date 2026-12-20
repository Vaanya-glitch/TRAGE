import type React from 'react';
import { X, Clock } from 'lucide-react';
import type { HistoryEntry } from '../types/layout';

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entries: HistoryEntry[];
  onSelectEntry: (entry: HistoryEntry) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  entries,
  onSelectEntry,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
      <aside className="w-full max-w-md bg-[#111929] border-l border-slate-800 h-full p-5 flex flex-col justify-between">
        <div className="flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Unified Scenario History
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            >
              <X size={16} />
            </button>
          </div>

          <p className="text-xs text-slate-400">
            All scenarios (1D Motion, 2D Projectile, River-Boat, Rain-Man) in
            one unified list.
          </p>

          {entries.length === 0 ? (
            <div className="rounded-xl bg-[#0b111e] border border-slate-800 p-6 text-center text-xs text-slate-500">
              No history entries yet. Layout placeholder active.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    onSelectEntry(entry);
                    onClose();
                  }}
                  className="text-left rounded-xl bg-[#0b111e] hover:bg-slate-800/70 border border-slate-800 p-3.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-400/30">
                      {entry.scenario}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 mt-2 line-clamp-2">
                    {entry.summary}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2 rounded-xl bg-[#151e30] hover:bg-slate-800 text-xs font-medium text-slate-200 border border-slate-700/80 transition"
        >
          Close Drawer
        </button>
      </aside>
    </div>
  );
};