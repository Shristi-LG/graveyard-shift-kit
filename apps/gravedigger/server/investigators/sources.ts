/** The public services Gravedigger reads. Answers are cached for 12 hours. */
import type { RunContext, SafeRequestInit } from '@gsk/core';
import semver from 'semver';
import { z } from 'zod';
import type { Vulnerability } from './classify';
import { parseRepo } from './target';

const CACHE_SEC = 12 * 60 * 60;
const MB = 1024 * 1024;

export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

export class RateLimitError extends Error {
  override name = 'RateLimitError';
}

async function getJson(
  ctx: RunContext,
  url: string,
  init: SafeRequestInit = {},
): Promise<unknown> {
  const response = await ctx.fetch(url, init);
  if (response.status === 404) throw new NotFoundError(`Not found: ${url}`);
  if (
    response.status === 429 ||
    (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
  ) {
    throw new RateLimitError('The request limit was reached');
  }
  if (!response.ok) {
    throw new Error(`${new URL(url).host} returned HTTP ${response.status}`);
  }
  return response.json();
}

async function cached<T>(
  ctx: RunContext,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const hit = await ctx.cache.get<{ value: T }>(key);
  if (hit) return hit.value;
  const value = await load();
  await ctx.cache.set(key, { value }, CACHE_SEC);
  return value;
}

// --- The repository being dug -------------------------------------------------

/** Returns null when the file does not exist. */
export async function fetchRepoFile(
  ctx: RunContext,
  repo: string,
  branch: string | undefined,
  file: string,
): Promise<unknown> {
  const ref = (branch ?? 'HEAD').split('/').map(encodeURIComponent).join('/');
  try {
    return await getJson(
      ctx,
      `https://raw.githubusercontent.com/${repo}/${ref}/${file}`,
      { maxBytes: 12 * MB },
    );
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    if (error instanceof SyntaxError) throw new Error(`${file} is not valid JSON`);
    throw error;
  }
}

// --- npm registry and deps.dev ------------------------------------------------

const versionManifest = z.object({
  version: z.string(),
  deprecated: z.union([z.string(), z.boolean()]).optional(),
  repository: z
    .union([z.string(), z.object({ url: z.string().optional() })])
    .optional()
    .catch(undefined),
});

export interface VersionInfo {
  version: string;
  deprecated?: string;
  /** `owner/name` of the source repository, when it is on GitHub. */
  repo?: string;
}

/** Reads `owner/name` from the many ways npm packages write a repository. */
export function githubRepoFrom(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const text = value.trim();
  const match =
    /github\.com[/:]([^/]+\/[^/#?]+)/i.exec(text) ??
    /^(?:github:)?([\w-]+\/[\w.-]+)(?:#.*)?$/i.exec(text);
  return (match && parseRepo(match[1]!)) || undefined;
}

/** `tag` is a version number or "latest". */
export function fetchVersion(
  ctx: RunContext,
  name: string,
  tag: string,
): Promise<VersionInfo> {
  return cached(ctx, `npm:${name}@${tag}`, async () => {
    const path = `${name.replace('/', '%2F')}/${encodeURIComponent(tag)}`;
    const data = versionManifest.parse(
      await getJson(ctx, `https://registry.npmjs.org/${path}`),
    );
    const { deprecated, repository } = data;
    return {
      version: data.version,
      deprecated: deprecated
        ? typeof deprecated === 'string'
          ? deprecated.slice(0, 500)
          : 'no reason given'
        : undefined,
      repo: githubRepoFrom(typeof repository === 'string' ? repository : repository?.url),
    };
  });
}

const history = z.object({
  versions: z.array(
    z.object({
      versionKey: z.object({ version: z.string() }),
      publishedAt: z.string().optional(),
    }),
  ),
});

export interface History {
  versions: string[];
  /** ISO time of the newest stable release. */
  lastRelease?: string;
}

export function fetchHistory(ctx: RunContext, name: string): Promise<History> {
  return cached(ctx, `history:${name}`, async () => {
    const data = history.parse(
      await getJson(
        ctx,
        `https://api.deps.dev/v3/systems/npm/packages/${encodeURIComponent(name)}`,
        { maxBytes: 8 * MB },
      ),
    );
    // Canary and nightly builds do not count as releases.
    const releases = data.versions
      .filter((v) => !semver.prerelease(v.versionKey.version))
      .flatMap((v) => (v.publishedAt ? [Date.parse(v.publishedAt)] : []))
      .filter(Number.isFinite);
    return {
      versions: data.versions.map((v) => v.versionKey.version),
      lastRelease: releases.length
        ? new Date(releases.reduce((a, b) => Math.max(a, b))).toISOString()
        : undefined,
    };
  });
}

// --- GitHub -------------------------------------------------------------------

export function fetchArchived(
  ctx: RunContext,
  repo: string,
  token: string | undefined,
): Promise<boolean> {
  return cached(ctx, `archived:${repo.toLowerCase()}`, async () => {
    const headers: Record<string, string> = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    };
    if (token) headers.authorization = `Bearer ${token}`;
    try {
      const data = await getJson(ctx, `https://api.github.com/repos/${repo}`, {
        headers,
      });
      return z.object({ archived: z.boolean() }).parse(data).archived;
    } catch (error) {
      // Moved or deleted repositories are common and tell us nothing.
      if (error instanceof NotFoundError) return false;
      throw error;
    }
  });
}

// --- OSV ----------------------------------------------------------------------

const batchAnswer = z.object({
  results: z.array(z.object({ vulns: z.array(z.object({ id: z.string() })).optional() })),
});

/** Returns the vulnerability ids for each package, in the same order. */
export async function queryVulnerabilityIds(
  ctx: RunContext,
  packages: { name: string; version: string }[],
): Promise<string[][]> {
  if (packages.length === 0) return [];
  const data = batchAnswer.parse(
    await getJson(ctx, 'https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        queries: packages.map(({ name, version }) => ({
          package: { name, ecosystem: 'npm' },
          version,
        })),
      }),
      maxBytes: 8 * MB,
    }),
  );
  if (data.results.length !== packages.length) {
    throw new Error('OSV returned an incomplete answer');
  }
  return data.results.map((result) => result.vulns?.map((v) => v.id) ?? []);
}

const advisory = z.object({
  id: z.string(),
  summary: z.string().optional(),
  withdrawn: z.string().optional(),
  database_specific: z.object({ severity: z.string().optional() }).optional(),
  affected: z
    .array(
      z.object({
        package: z.object({ name: z.string(), ecosystem: z.string() }).optional(),
        ranges: z
          .array(
            z.object({
              type: z.string(),
              events: z.array(
                z.object({
                  introduced: z.string().optional(),
                  fixed: z.string().optional(),
                }),
              ),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});

export type Advisory = z.infer<typeof advisory>;

export function fetchAdvisory(ctx: RunContext, id: string): Promise<Advisory> {
  return cached(ctx, `osv:${id}`, async () =>
    advisory.parse(
      await getJson(ctx, `https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, {
        maxBytes: 8 * MB,
      }),
    ),
  );
}

/** What an advisory means for one installed version. Null when withdrawn. */
export function toVulnerability(
  data: Advisory,
  name: string,
  version: string,
): Vulnerability | null {
  if (data.withdrawn) return null;
  const rating = data.database_specific?.severity?.toLowerCase();
  const level = data.id.startsWith('MAL-')
    ? 'critical' // a report of a malicious package
    : rating === 'critical' || rating === 'high' || rating === 'low'
      ? rating
      : rating === 'moderate' || rating === 'medium'
        ? 'moderate'
        : 'unrated';

  let fixed: string | undefined;
  const ranges = (data.affected ?? [])
    .filter((a) => a.package?.name === name && a.package.ecosystem === 'npm')
    .flatMap((a) => a.ranges ?? [])
    .filter((range) => range.type === 'SEMVER');
  for (const range of ranges) {
    // Events come in order: introduced, then the version that fixed it.
    let affected = false;
    for (const event of range.events) {
      if (event.introduced !== undefined) {
        const from = event.introduced === '0' ? '0.0.0' : event.introduced;
        affected = Boolean(semver.valid(from)) && semver.gte(version, from);
      } else if (event.fixed && semver.valid(event.fixed)) {
        if (affected && semver.lt(version, event.fixed)) fixed ??= event.fixed;
        affected = false;
      }
    }
  }

  return { id: data.id, level, summary: data.summary ?? data.id, fixed };
}
