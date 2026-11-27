/** The whole dig, with the public services replaced by fixed answers. */
import { createMemoryStore, createOracle, createRunner, type SafeFetch } from '@gsk/core';
import { createShiftServer } from '@gsk/server';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createGravedigger } from '../server/investigators';

interface Pack {
  latest: string;
  versions: Record<string, { published: string; deprecated?: string }>;
  repo?: string;
}

const NEW = '2026-06-01T00:00:00Z';
const OLD = '2020-01-01T00:00:00Z';
const PACKAGES: Record<string, Pack> = {
  healthy: { latest: '1.0.0', versions: { '1.0.0': { published: NEW } } },
  gone: {
    latest: '1.0.0',
    versions: { '1.0.0': { published: OLD, deprecated: 'Use other instead' } },
  },
  buried: {
    latest: '2.0.0',
    versions: { '2.0.0': { published: NEW } },
    repo: 'owner/archived',
  },
  holes: {
    latest: '1.2.0',
    versions: { '1.0.0': { published: OLD }, '1.2.0': { published: NEW } },
  },
};

function fakeFetch({ osvDown = false, githubLimited = false } = {}) {
  const calls: { url: string; auth: string | null }[] = [];
  const fetch: SafeFetch = async (url, init) => {
    calls.push({ url, auth: new Headers(init?.headers).get('authorization') });
    const { host, pathname } = new URL(url);
    const parts = pathname.split('/').slice(1).map(decodeURIComponent);
    const missing = new Response('{}', { status: 404 });

    if (host === 'raw.githubusercontent.com') {
      if (parts[1] !== 'project') return missing;
      if (parts.at(-1) !== 'package.json') return missing;
      return Response.json({
        dependencies: {
          healthy: '^1.0.0',
          gone: '1.0.0',
          buried: '^2.0.0',
          nowhere: '1.0.0',
        },
        devDependencies: { holes: '^1.0.0' },
      });
    }
    if (host === 'registry.npmjs.org') {
      const pack = PACKAGES[parts[0]!];
      const version = parts[1] === 'latest' ? pack?.latest : parts[1]!;
      const info = pack?.versions[version!];
      if (!info) return missing;
      return Response.json({
        version,
        deprecated: info.deprecated,
        repository: pack!.repo && `git+https://github.com/${pack!.repo}.git`,
      });
    }
    if (host === 'api.deps.dev') {
      const pack = PACKAGES[parts.at(-1)!];
      if (!pack) return missing;
      return Response.json({
        versions: Object.entries(pack.versions).map(([version, info]) => ({
          versionKey: { version },
          publishedAt: info.published,
        })),
      });
    }
    if (host === 'api.github.com') {
      return githubLimited
        ? new Response('{}', {
            status: 403,
            headers: { 'x-ratelimit-remaining': '0' },
          })
        : Response.json({ archived: true });
    }
    if (pathname === '/v1/querybatch') {
      if (osvDown) return new Response('', { status: 503 });
      const { queries } = JSON.parse(String(init!.body));
      return Response.json({
        results: queries.map((q: { package: { name: string } }) =>
          q.package.name === 'holes' ? { vulns: [{ id: 'GHSA-1' }] } : {},
        ),
      });
    }
    return Response.json({
      id: 'GHSA-1',
      summary: 'Leaks secrets',
      database_specific: { severity: 'CRITICAL' },
      affected: [
        {
          package: { name: 'holes', ecosystem: 'npm' },
          ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.2.0' }] }],
        },
      ],
    });
  };
  return { fetch, calls };
}

async function dig(
  repo: string,
  options: Parameters<typeof fakeFetch>[0] = {},
  githubToken?: string,
) {
  const app = createGravedigger({
    githubToken,
    now: () => new Date('2026-11-01T00:00:00Z'),
  });
  const store = createMemoryStore();
  const { fetch, calls } = fakeFetch(options);
  const runner = createRunner({ app, store, oracle: createOracle(), fetch });
  const server = request(createShiftServer({ app, store, runner }));
  const started = await server.post('/api/runs').send({ repo });
  expect(started.status).toBe(202);
  await runner.idle();
  const run = (await store.getRun(started.body.runId))!;
  const findings = await store.getFindings(run.id);
  return { run, findings, calls };
}

describe('a dig', () => {
  it('finds each kind of problem and scores the project', async () => {
    const { run, findings } = await dig('https://github.com/owner/project');
    expect(run.status).toBe('done');
    expect(findings.map((f) => [f.key, f.severity, f.kinds])).toEqual([
      ['buried', 'doom', ['archived']],
      ['gone', 'doom', ['deprecated', 'stale']],
      ['holes', 'omen', ['vulnerable']], // development only, so capped
    ]);
    // gone 85, buried 50, holes 50, healthy 0; "nowhere" could not be checked.
    expect(run.summary).toMatchObject({ checked: 4, score: 46 });
    expect(run.summary.warnings?.join()).toContain('1 package could not be checked');
    expect(findings.find((f) => f.key === 'holes')?.fix?.commands).toEqual([
      'npm install holes@1.2.0 --save-dev',
    ]);
    expect(findings.find((f) => f.key === 'gone')?.fix).toBeUndefined();
  });

  it('sends the token to the GitHub API only', async () => {
    const { calls } = await dig('owner/project', {}, 'secret-token');
    const withToken = calls.filter((c) => c.auth);
    expect(withToken.length).toBeGreaterThan(0);
    expect(withToken.every((c) => c.url.startsWith('https://api.github.com/'))).toBe(
      true,
    );
  });

  it('says so when vulnerabilities could not be checked', async () => {
    const { run } = await dig('owner/project', { osvDown: true });
    expect(run.status).toBe('done');
    expect(run.summary.warnings?.join()).toContain('Vulnerabilities were NOT checked');
  });

  it('says so when GitHub refuses requests', async () => {
    const { run, findings } = await dig('owner/project', { githubLimited: true });
    expect(findings.map((f) => f.key)).not.toContain('buried');
    expect(run.summary.warnings?.join()).toContain('archived-repository check');
  });

  it('fails clearly when there is no package.json', async () => {
    const { run } = await dig('owner/empty');
    expect(run.status).toBe('failed');
    expect(run.error).toContain('No package.json found');
  });
});
