import type { StoredFinding } from '@gsk/core';
import { SeanceLog, useRunStream } from '@gsk/ui';
import { useEffect, useState } from 'react';
import { readJson } from './api';
import { Graveyard } from './Graveyard';
import { toGraves } from './graves';

/** The live log of one dig and, when it finishes, its graveyard. */
export function DigReport({ runId }: { runId: string }) {
  const { lines, state, summary } = useRunStream(runId);
  const [findings, setFindings] = useState<StoredFinding[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (state !== 'done') return;
    const controller = new AbortController();
    fetch(`/api/runs/${encodeURIComponent(runId)}/findings`, {
      signal: controller.signal,
    })
      .then((r) => readJson<{ findings: StoredFinding[] }>(r))
      .then((body) => setFindings(body.findings))
      .catch(() => {
        if (!controller.signal.aborted) setError('The findings could not be loaded.');
      });
    return () => controller.abort();
  }, [runId, state]);

  return (
    <section id="report" aria-labelledby="report-title" className="scroll-mt-8">
      <h2 id="report-title" className="text-center font-display text-4xl sm:text-5xl">
        {state === 'done' ? 'The graveyard' : 'The dig'}
      </h2>

      <div className="mt-8">
        <SeanceLog lines={lines} busy={state === 'live'} />
        <p role="status" className="mt-2 text-center text-sm text-muted">
          {state === 'live' && 'Digging. Large projects can take a minute.'}
          {state === 'done' && 'The dig is complete.'}
          {state === 'failed' && 'The dig failed. The last log line says why.'}
          {state === 'lost' &&
            'This report is no longer available, or the connection was lost.'}
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-center text-doom">
          ✕ {error}
        </p>
      )}

      {summary?.warnings?.length ? (
        <div className="mt-6 rounded-2xl border border-omen/60 bg-surface/90 p-5">
          <h3 className="font-semibold text-omen">▲ This report is incomplete</h3>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {summary.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {state === 'done' && findings && (
        <>
          <Graveyard
            graves={toGraves(findings)}
            score={summary?.score ?? 0}
            checked={summary?.checked ?? 0}
          />
          <p className="mt-8 text-center">
            <a
              href={`/api/runs/${encodeURIComponent(runId)}/report.md`}
              download="morning-report.md"
              className="text-primary underline hover:text-ink"
            >
              Download the Morning Report (Markdown)
            </a>
          </p>
        </>
      )}
    </section>
  );
}
