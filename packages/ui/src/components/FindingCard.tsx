import type { StoredFinding } from '@gsk/core';
import { SeverityBadge } from './SeverityBadge';

export function FindingCard({ finding }: { finding: StoredFinding }) {
  return (
    <article className="h-full rounded-2xl border border-ink/15 bg-surface/90 p-5 text-left">
      <div className="flex flex-wrap items-center gap-3">
        <SeverityBadge severity={finding.severity} />
        <h3 className="font-mono font-semibold break-all">{finding.title}</h3>
      </div>
      <p className="mt-3 text-sm">{finding.epitaph}</p>
      {finding.fix?.commands?.map((command) => (
        <code
          key={command}
          className="mt-3 block overflow-x-auto rounded-lg bg-bg px-3 py-2 font-mono text-xs text-alive"
        >
          {command}
        </code>
      ))}
    </article>
  );
}
