export function WorkingDots({ label = "Working" }: { label?: string }) {
  return (
    <span className="working-status" role="status" aria-live="polite">
      <span>{label}</span>
      <span className="working-dots" aria-hidden="true">
        <span className="dot" />
        <span className="dot" />
        <span className="dot" />
      </span>
    </span>
  );
}