import type { HealthResponse } from '@gsk/core';
import { useCallback, useEffect, useState } from 'react';

export type HealthState =
  { status: 'loading' } | { status: 'ok'; data: HealthResponse } | { status: 'error' };

export function useHealth() {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]);

    fetch('/api/health', { signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<HealthResponse>;
      })
      .then((data) => setHealth({ status: 'ok', data }))
      .catch(() => {
        // An abort from unmounting is not an error worth showing.
        if (!controller.signal.aborted) setHealth({ status: 'error' });
      });

    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setHealth({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { health, retry };
}
