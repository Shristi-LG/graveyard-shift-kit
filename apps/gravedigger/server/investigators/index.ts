import { defineShiftApp, type Finding, type RunContext } from '@gsk/core';
import semver from 'semver';
import type { GraveEvidence } from '../../shared/report-types';
import {
  findSignals,
  fixCommands,
  scoreOf,
  severityOf,
  statusOf,
  zombieScore,
  type Facts,
  type Vulnerability,
} from './classify';
import { readDependencies, resolveVersion, type Dependency } from './manifest';
import { pool } from './pool';
import {
  fetchAdvisory,
  fetchArchived,
  fetchHistory,
  fetchRepoFile,
  fetchVersion,
  queryVulnerabilityIds,
  RateLimitError,
  toVulnerability,
} from './sources';
import { targetSchema, type Target } from './target';

export const MAX_DEPENDENCIES = 300;
const PARALLEL = 6;
/** Only the first findings get an AI-written epitaph, to limit cost. */
const MAX_AI_EPITAPHS = 20;

const packages = (count: number) => `${count} ${count === 1 ? 'package' : 'packages'}`;

const reason = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

interface Checked {
  dependency: Dependency;
  facts: Facts;
}

export function createGravedigger({
  githubToken,
  now = () => new Date(),
}: { githubToken?: string; now?: () => Date } = {}) {
  async function investigate(target: Target, ctx: RunContext): Promise<Finding[]> {
    const warnings: string[] = [];
    const warn = (message: string) => {
      warnings.push(message);
      ctx.log(message, 'warn');
    };

    ctx.log(`Reading package.json from ${target.repo}...`);
    const read = (file: string) => fetchRepoFile(ctx, target.repo, target.branch, file);
    const manifest = await read('package.json');
    if (manifest === null) {
      throw new Error(
        'No package.json found. The repository must be public, with package.json at its root.',
      );
    }
    let lock: unknown = null;
    try {
      lock = await read('package-lock.json');
    } catch (error) {
      ctx.log(`Could not read the lockfile: ${reason(error)}`, 'warn');
    }
    ctx.log(
      lock
        ? 'Found a lockfile: using the exact installed versions.'
        : 'No lockfile: using the lowest version each range allows.',
    );

    const parsed = readDependencies(manifest, lock ?? undefined);
    const { skipped } = parsed;
    let { dependencies } = parsed;
    if (skipped.length) {
      warn(
        `Skipped ${skipped.length} not from the npm registry: ${skipped.slice(0, 5).join(', ')}`,
      );
    }
    if (dependencies.length > MAX_DEPENDENCIES) {
      warn(
        `Only the first ${MAX_DEPENDENCIES} of ${dependencies.length} packages were checked.`,
      );
      dependencies = dependencies.slice(0, MAX_DEPENDENCIES);
    }
    ctx.log(`Summoning ${dependencies.length} spirits...`);

    // GitHub limits requests; after the first refusal, stop asking.
    let githubAvailable = true;
    let archiveFailures = 0;
    async function archivedRepo(repo: string | undefined) {
      if (!repo || !githubAvailable) {
        if (repo) archiveFailures += 1;
        return undefined;
      }
      try {
        const archived = await fetchArchived(ctx, repo, githubToken);
        return archived ? `https://github.com/${repo}` : undefined;
      } catch (error) {
        if (error instanceof RateLimitError) githubAvailable = false;
        archiveFailures += 1;
        return undefined;
      }
    }

    const failed: string[] = [];
    const results = await pool(dependencies, PARALLEL, async (dependency) => {
      ctx.signal.throwIfAborted();
      // One broken package must not stop the dig.
      try {
        const { name } = dependency;
        const [latest, history] = await Promise.all([
          fetchVersion(ctx, name, 'latest'),
          fetchHistory(ctx, name),
        ]);
        const version = resolveVersion(dependency, history.versions, latest.version);
        if (!version || !semver.valid(version)) {
          throw new Error(`no published version matches "${dependency.range}"`);
        }
        const installed =
          version === latest.version ? latest : await fetchVersion(ctx, name, version);
        const facts: Facts = {
          name,
          version,
          latest: latest.version,
          latestDeprecated: latest.deprecated !== undefined,
          deprecated: installed.deprecated,
          archivedRepo: await archivedRepo(latest.repo),
          lastRelease: history.lastRelease ? new Date(history.lastRelease) : undefined,
          vulnerabilities: [],
        };
        return { dependency, facts };
      } catch (error) {
        ctx.signal.throwIfAborted();
        failed.push(dependency.alias);
        ctx.log(`Could not check ${dependency.alias}: ${reason(error)}`, 'warn');
        return null;
      }
    });
    const checked = results.filter((r): r is Checked => r !== null);
    if (dependencies.length > 0 && checked.length === 0) {
      throw new Error('None of the packages could be checked');
    }
    if (failed.length) {
      warnings.push(
        `${packages(failed.length)} could not be checked and left out of the score.`,
      );
    }
    if (archiveFailures) {
      warn(
        `The archived-repository check was skipped for ${packages(archiveFailures)} (GitHub ${githubAvailable ? 'errors' : 'request limit'}).`,
      );
    }

    await addVulnerabilities(ctx, checked, warn);

    const scores: number[] = [];
    const findings: Finding[] = [];
    const time = now();
    for (const { dependency, facts } of checked) {
      const signals = findSignals(facts, time);
      scores.push(scoreOf(signals));
      const status = statusOf(signals);
      const severity = severityOf(signals, dependency.dev);
      if (status === 'Alive' || !severity) continue;

      ctx.log(
        `${dependency.alias}@${facts.version}: ${status}`,
        severity === 'whisper' ? 'info' : 'warn',
      );
      const evidence: GraveEvidence = {
        name: dependency.alias,
        version: facts.version,
        latest: facts.latest,
        exact: Boolean(dependency.locked),
        dev: dependency.dev,
        status,
        score: scoreOf(signals),
        signals,
      };
      const commands = fixCommands(facts, dependency);
      findings.push({
        key: dependency.alias,
        severity,
        kinds: signals.map((s) => s.kind),
        title: `${dependency.alias}@${facts.version}`,
        epitaph: signals
          .map((s) => s.detail)
          .join(' ')
          .slice(0, 2000),
        evidence: { ...evidence },
        fix: commands.length ? { commands } : undefined,
      });
    }

    await writeEpitaphs(ctx, findings);
    ctx.setStats({
      score: zombieScore(scores),
      checked: checked.length,
      warnings,
    });
    return findings;
  }

  return defineShiftApp({
    name: 'gravedigger',
    targetSchema,
    investigator: investigate,
  });
}

async function addVulnerabilities(
  ctx: RunContext,
  checked: Checked[],
  warn: (message: string) => void,
) {
  ctx.log('Consulting OSV for known vulnerabilities...');
  try {
    const ids = await queryVulnerabilityIds(
      ctx,
      checked.map(({ facts }) => facts),
    );
    let missed = 0;
    await pool(checked, PARALLEL, async ({ facts }, index) => {
      for (const id of ids[index]!) {
        ctx.signal.throwIfAborted();
        let found: Vulnerability | null;
        try {
          found = toVulnerability(
            await fetchAdvisory(ctx, id),
            facts.name,
            facts.version,
          );
        } catch {
          // Still report it, even when the details cannot be loaded.
          missed += 1;
          found = { id, level: 'unrated', summary: id };
        }
        if (found) facts.vulnerabilities.push(found);
      }
    });
    if (missed) warn(`Details of ${missed} vulnerabilities could not be loaded.`);
  } catch (error) {
    ctx.signal.throwIfAborted();
    warn(`Vulnerabilities were NOT checked: ${reason(error)}`);
  }
}

async function writeEpitaphs(ctx: RunContext, findings: Finding[]) {
  const previous = new Map(ctx.previousFindings.map((f) => [f.key, f]));
  const fresh: Finding[] = [];
  for (const finding of findings) {
    const old = previous.get(finding.key);
    // Reuse the wording when nothing changed since the last run.
    if (old && old.title === finding.title && old.kinds.join() === finding.kinds.join()) {
      finding.epitaph = old.epitaph;
    } else if (finding.severity !== 'whisper') {
      fresh.push(finding);
    }
  }
  await pool(fresh.slice(0, MAX_AI_EPITAPHS), 3, async (finding) => {
    finding.epitaph = await ctx.oracle.explain(
      'Explain in plain English why this npm package is a risk. Use only these facts.',
      finding.evidence,
      finding.epitaph,
    );
  });
}
