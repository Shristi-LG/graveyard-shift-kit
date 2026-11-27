import type { LogEntry } from '@gsk/core';
import { useEffect, useRef } from 'react';

const COLOR = { info: 'text-alive', warn: 'text-omen', error: 'text-doom' };
const MARK = { info: '›', warn: '▲', error: '✕' };

/** A terminal-style live log. Screen readers announce each new line. */
export function SeanceLog({ lines, busy }: { lines: LogEntry[]; busy: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  // Keep the newest line in view.
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [lines.length]);

  return (
    <div
      ref={box}
      role="log"
      aria-label="Séance log"
      aria-busy={busy}
      tabIndex={0}
      className="h-64 overflow-y-auto rounded-2xl border border-ink/15 bg-bg/90 p-4 text-left font-mono text-sm"
    >
      <ol>
        {lines.map((line) => (
          <li key={line.seq} className="flex gap-3 py-0.5">
            <span aria-hidden="true" className={COLOR[line.level]}>
              {MARK[line.level]}
            </span>
            {line.level !== 'info' && <span className="sr-only">{line.level}:</span>}
            <span className="break-all">{line.msg}</span>
          </li>
        ))}
      </ol>
      {busy && (
        <span aria-hidden="true" className="gsk-pulse text-alive">
          ▌
        </span>
      )}
    </div>
  );
}
