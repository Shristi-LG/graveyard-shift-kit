/** Covers the screen while a sleeping free-tier server wakes up. */
export function CryptLoader({ onSkip }: { onSkip: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-bg/95 p-6 text-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crypt-title"
    >
      <span className="gsk-pulse text-6xl" aria-hidden="true">
        🕯️
      </span>
      <h2 id="crypt-title" className="font-display text-4xl text-primary">
        The crypt is waking up...
      </h2>
      <p className="max-w-sm text-muted">
        The server was asleep. The first load can take up to a minute.
      </p>
      <button
        type="button"
        autoFocus
        onClick={onSkip}
        className="rounded-lg border border-primary px-4 py-2 text-sm hover:bg-primary/20"
      >
        Look around while it wakes
      </button>
    </div>
  );
}
