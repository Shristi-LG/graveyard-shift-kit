import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createShiftServer } from '@gsk/server';
import * as fc from 'fast-check';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

const clientDir = mkdtempSync(join(tmpdir(), 'gsk-client-'));
writeFileSync(join(clientDir, 'index.html'), '<title>spa</title>');
afterAll(() => rmSync(clientDir, { recursive: true, force: true }));

const server = (connected = false) =>
  createShiftServer({ name: 'gravedigger', clientDir, isDbConnected: () => connected });

const segment = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/);

describe('GET /api/health', () => {
  it.each([
    [true, 'connected'],
    [false, 'disconnected'],
  ])('reports the database state (%s)', async (connected, db) => {
    const res = await request(server(connected)).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', app: 'gravedigger', db, version: '0.1.0' });
  });
});

describe('errors', () => {
  it('returns a JSON 404 for any unknown API path', async () => {
    const app = server();
    await fc.assert(
      fc.asyncProperty(segment, async (name) => {
        fc.pre(name !== 'health');
        const res = await request(app).get(`/api/${name}`);
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
      }),
      { numRuns: 100 },
    );
  });

  it('returns a JSON 400 for a broken request body', async () => {
    const res = await request(server())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{nope');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('built client', () => {
  it('serves index.html for any page path', async () => {
    const app = server();
    await fc.assert(
      fc.asyncProperty(segment, async (name) => {
        fc.pre(!name.startsWith('api'));
        const res = await request(app).get(`/${name}`);
        expect(res.status).toBe(200);
        expect(res.text).toContain('<title>spa</title>');
      }),
      { numRuns: 100 },
    );
  });
});
