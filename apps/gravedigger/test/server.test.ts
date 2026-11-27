import { createMemoryStore, createOracle, createRunner } from '@gsk/core';
import { createShiftServer } from '@gsk/server';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRehearsalApp } from '../server/rehearsal';

function setup() {
  const app = createRehearsalApp({ delayMs: 5 });
  const store = createMemoryStore();
  const runner = createRunner({ app, store, oracle: createOracle() });
  return { server: createShiftServer({ app, store, runner }), runner };
}

describe('rehearsal dig', () => {
  it('streams the log of a live run over HTTP', async () => {
    const { server } = setup();
    const listener = server.listen(0);
    try {
      const { port } = listener.address() as { port: number };
      const base = `http://127.0.0.1:${port}/api/runs`;
      const started = await fetch(base, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ repo: 'sample/graveyard' }),
      });
      const { runId } = (await started.json()) as { runId: string };

      // The stream ends by itself when the run finishes.
      const stream = await fetch(`${base}/${runId}/stream`, {
        signal: AbortSignal.timeout(5000),
      });
      const text = await stream.text();
      const sequence = [...text.matchAll(/"seq":(\d+)/g)].map((m) => Number(m[1]));
      expect(sequence).toEqual([...sequence.keys()]); // every line once, in order
      expect(text).toContain('Rehearsal dig');
      expect(text).toContain('"status":"done"');
      expect(text).toContain('"score":24');
    } finally {
      listener.close();
    }
  });

  it('refuses real repositories until digging is built', async () => {
    const res = await request(setup().server)
      .post('/api/runs')
      .send({ repo: 'expressjs/express' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not built yet/);
  });
});
