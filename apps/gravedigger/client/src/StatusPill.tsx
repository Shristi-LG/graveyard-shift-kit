import type { HealthState } from './use-health';

export function StatusPill({
  health,
  retry,
}: {
  health: HealthState;
  retry: () => void;
}) {
  const view =
    health.status === 'loading'
      ? { icon: '◌', color: 'text-omen', text: 'Waking the server' }
      : health.status === 'error'
        ? { icon: '✕', color: 'text-doom', text: 'Server unreachable' }
        : health.data.db === 'connected'
          ? { icon: '●', color: 'text-alive', text: 'Online · database connected' }
          : { icon: '▲', color: 'text-omen', text: 'Online · no database' };

  return (
    <div className="flex items-center gap-2 text-xs">
      <p
        role="status"
        className="flex items-center gap-2 rounded-full border border-ink/15 bg-surface/80 px-3 py-1.5"
      >
        <span aria-hidden="true" className={view.color}>
          {view.icon}
        </span>
        {view.text}
        {health.status === 'ok' && (
          <span className="text-muted">v{health.data.version}</span>
        )}
      </p>
      {health.status === 'error' && (
        <button type="button" onClick={retry} className="underline hover:text-primary">
          Retry
        </button>
      )}
    </div>
  );
}
