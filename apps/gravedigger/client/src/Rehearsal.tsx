import type { StoredFinding } from '@gsk/core';
import { FindingCard, SeanceLog, useRunStream } from '@gsk/ui';
import { useEffect, useState } from 'react';
import { SAMPLE_REPO } from '../../shared/sample-graves';

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error?.message ?? `The server returned ${response.status}`);
  }
  return body as T;
}

/** Runs the sample investigator and shows its live log and findings. */
export function Rehearsal() {
  const [runId, setRunId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<{
    runId: string;
    findings: StoredFinding[];
  }>();
  const { lines, state } = useRunStream(runId);
  const busy = starting || state === 'live';

  const start = async () => {
    setStarting(true);
    setError('');
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ repo: SAMPLE_REPO }),
      });
      setRunId((await readJson<{ runId: string }>(response)).runId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The dig could not start');
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (!runId || state !== 'done') return;
    const controller = new AbortController();
    fetch(`/api/runs/${runId}/findings`, { signal: controller.signal })
      .then((r) => readJson<{ findings: StoredFinding[] }>(r))
      .then(({ findings }) => setResults({ runId, findings }))
      .catch(() => {
        if (!controller.signal.aborted) setError('The findings could not be loaded');
      });
    return () => controller.abort();
  }, [runId, state]);

  const findings = results?.runId === runId ? results.findings : [];

  return (
    <section id="rehearsal" aria-labelledby="rehearsal-title" className="scroll-mt-8">
      <div className="text-center">
        <h2 id="rehearsal-title" className="font-display text-4xl sm:text-5xl">
          Rehearse a dig
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-muted">
          Run the whole night shift on invented packages and watch the log arrive live.
        </p>
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="mt-6 cursor-pointer rounded-xl bg-primary px-8 py-3 font-semibold text-bg hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? 'Digging...' : runId ? 'Dig again' : 'Start digging'}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-center text-doom">
          ✕ {error}
        </p>
      )}

      {runId && (
        <div className="mt-8">
          <SeanceLog lines={lines} busy={state === 'live'} />
          <p role="status" className="mt-2 text-center text-sm text-muted">
            {state === 'failed' && 'The dig failed. See the log for the reason.'}
            {state === 'lost' && 'The live connection was lost. Try digging again.'}
            {state === 'done' && 'The dig is complete.'}
          </p>
        </div>
      )}

      {runId && findings.length > 0 && (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {findings.map((finding) => (
              <li key={finding.key}>
                <FindingCard finding={finding} />
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center">
            <a
              href={`/api/runs/${runId}/report.md`}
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
