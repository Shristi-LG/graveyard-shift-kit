import type { LogEntry, RunStatus, Summary } from '@gsk/core';
import { useEffect, useState } from 'react';

export interface RunStream {
  lines: LogEntry[];
  /** `lost` means the live connection ended before the run did. */
  state: 'idle' | 'live' | 'done' | 'failed' | 'lost';
  summary?: Summary;
}

const IDLE: RunStream = { lines: [], state: 'idle' };

/** Follows a run's live log. Pass null when there is no run. */
export function useRunStream(runId: string | null): RunStream {
  const [result, setResult] = useState<{ runId: string; stream: RunStream }>();

  useEffect(() => {
    if (!runId) return;
    let stream: RunStream = { lines: [], state: 'live' };
    const update = (change: Partial<RunStream>) => {
      stream = { ...stream, ...change };
      setResult({ runId, stream });
    };
    const source = new EventSource(`/api/runs/${encodeURIComponent(runId)}/stream`);

    source.addEventListener('log', (event) => {
      const line = JSON.parse(event.data) as LogEntry;
      // After a reconnect the server repeats earlier lines.
      if (line.seq > (stream.lines.at(-1)?.seq ?? -1)) {
        update({ lines: [...stream.lines, line] });
      }
    });
    source.addEventListener('done', (event) => {
      const { status, summary } = JSON.parse(event.data) as {
        status: RunStatus;
        summary: Summary;
      };
      source.close();
      update({ state: status === 'done' ? 'done' : 'failed', summary });
    });
    source.onerror = () => {
      // The browser retries by itself unless the connection is closed for good.
      if (source.readyState === EventSource.CLOSED) update({ state: 'lost' });
    };

    return () => source.close();
  }, [runId]);

  if (!runId) return IDLE;
  // Until the first update arrives, ignore the result of an earlier run.
  return result?.runId === runId ? result.stream : { lines: [], state: 'live' };
}
