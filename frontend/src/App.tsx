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
import type { InputTab } from './types/layout';

export function App() {
  const [activeTab, setActiveTab] = useState<InputTab>('text');
  const [problemText, setProblemText] = useState<string>('');
  const [cardStatus, setCardStatus] = useState<CardStatus>('idle');
  const [extractionOutput, setExtractionOutput] = useState<ExtractionPayload | null>(null);

  const handleExtractAndAnalyze = async () => {
    if (!problemText.trim()) return;

    setCardStatus('working');
    setExtractionOutput(null);

    try {
      const response = await fetch('/api/extract-brain1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemText }),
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
      setCardStatus('idle');
    }
  };

  const handleClear = () => {
    setProblemText('');
    setExtractionOutput(null);
    setCardStatus('idle');
  };

  const handleConfirm = (confirmedParts: Record<string, Record<string, string>>) => {
    console.log('Confirmed parameters:', confirmedParts);
  };

  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100 p-6">
      <div className="mx-auto max-w-6xl flex flex-col gap-5">
        <InputCard
          activeTab={activeTab}
          onTabChange={setActiveTab}
          problemText={problemText}
          onProblemTextChange={setProblemText}
          onExtractAndAnalyze={handleExtractAndAnalyze}
          onClear={handleClear}
        />

        <ConfirmationCard
          status={cardStatus}
          data={extractionOutput}
          onConfirm={handleConfirm}
        />
      </div>
    </main>
  );
}

export default App;