import { useState } from 'react';
import { InputCard } from './components/InputCard';
import {
  ConfirmationCard,
  type CardStatus,
  type ExtractionPayload,
} from './ConfirmationCard';
import {
  mapBrain1ToConfirmationPayload,
  type Brain1Response,
} from './brain1Mapper';

// Mode buttons are a HINT to Brain 1. The values match the backend's allowed modes.
type ModeId = 'linear_1d' | 'projectile_2d' | 'relative_2d';

// Each letter of TRAGE lights up in turn: dim, glowing, then dim again.
// The delay for each letter is set inline, so the letters glow one after another.
const TRAGE_TITLE_CSS = `
@keyframes trage-letter {
  0%, 100% {
    color: #334155;
    text-shadow: none;
  }
  15%, 25% {
    color: #67e8f9;
    text-shadow: 0 0 10px rgba(34, 211, 238, 0.95), 0 0 26px rgba(167, 139, 250, 0.8);
  }
  40% {
    color: #334155;
    text-shadow: none;
  }
}
.trage-letter {
  display: inline-block;
  animation: trage-letter 3s ease-in-out infinite;
}
`;

const TRAGE_LETTERS = 'TRAGE'.split('');

const MODE_BUTTONS: { id: ModeId; label: string }[] = [
  { id: 'linear_1d', label: '1-D' },
  { id: 'projectile_2d', label: '2-D' },
  { id: 'relative_2d', label: 'Relative Motion' },
];

export function App() {
  const [problemText, setProblemText] = useState<string>('');
  const [selectedMode, setSelectedMode] = useState<ModeId | null>(null);
  const [cardStatus, setCardStatus] = useState<CardStatus>('idle');
  const [extractionOutput, setExtractionOutput] = useState<ExtractionPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleExtractAndAnalyze = async () => {
    if (!problemText.trim()) return;

    setCardStatus('working');
    setExtractionOutput(null);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/extract-brain1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemText, mode: selectedMode ?? undefined }),
      });

      if (!response.ok) {
        throw new Error('Failed to extract parameters from Brain 1');
      }

      const brain1Data: Brain1Response = await response.json();
      const mappedPayload = mapBrain1ToConfirmationPayload(brain1Data, { problemText });

      setExtractionOutput(mappedPayload);
      setCardStatus('ready');
    } catch (error) {
      console.error(error);
      setErrorMessage('The server is busy right now (high demand or quota limit). Please wait 15–20 seconds and click Extract & Analyze again.');
      setCardStatus('idle');
    }
  };

  // Clear only empties the question box and the card.
  const handleClear = () => {
    setProblemText('');
    setExtractionOutput(null);
    setCardStatus('idle');
  };

  // Reset puts the whole screen back to its starting state, including the mode.
  const handleReset = () => {
    setProblemText('');
    setExtractionOutput(null);
    setCardStatus('idle');
    setSelectedMode(null);
  };

  const handleConfirm = (confirmedParts: Record<string, Record<string, string>>) => {
    console.log('Confirmed parameters:', confirmedParts);
  };

  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100 p-4 sm:p-8 flex items-start justify-center">
      <style>{TRAGE_TITLE_CSS}</style>
      {/* Outer frame around the whole layout */}
      <div className="w-full max-w-6xl rounded-[2rem] border-2 border-cyan-400/35 bg-[#0a1020] p-6 sm:p-8 shadow-[0_0_50px_-12px_rgba(34,211,238,0.35)] flex flex-col gap-6">
        {/* Top bar: title and mode hint on the left, History and Reset on the right */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h1 className="text-4xl font-black tracking-[0.25em]">
                {TRAGE_LETTERS.map((letter, i) => (
                  <span
                    key={i}
                    className="trage-letter"
                    style={{ animationDelay: `${i * 0.4}s` }}
                  >
                    {letter}
                  </span>
                ))}
              </h1>
              <p className="mt-1 text-[10px] uppercase tracking-[0.35em] text-white">
                Kinematics, visualised
              </p>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Motion type">
              {MODE_BUTTONS.map((mode) => {
                const isActive = selectedMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedMode(isActive ? null : mode.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      isActive
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/50'
                        : 'bg-[#111929] text-slate-300 border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled
              title="Coming next"
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-[#111929] text-slate-500 cursor-not-allowed"
            >
              History
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-[#151e30] text-slate-300 hover:bg-slate-800 transition"
            >
              Reset
            </button>
          </div>
        </header>

        <div className="grid gap-5 md:grid-cols-2 items-stretch">
          <InputCard
            problemText={problemText}
            onProblemTextChange={setProblemText}
            onExtractAndAnalyze={handleExtractAndAnalyze}
            onClear={handleClear}
          />

          <ConfirmationCard
            status={cardStatus}
            data={extractionOutput}
            errorMessage={errorMessage}
            onConfirm={handleConfirm}
          />
        </div>
      </div>
    </main>
  );
}

export default App;