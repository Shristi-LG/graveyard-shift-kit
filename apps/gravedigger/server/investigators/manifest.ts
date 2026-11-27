/** Reads package.json and package-lock.json. */
import semver from 'semver';
import { z } from 'zod';

export interface Dependency {
  /** The name on the npm registry. */
  name: string;
  /** The name used in this project (differs for aliases). */
  alias: string;
  range: string;
  /** Exact version from the lockfile, when there is one. */
  locked?: string;
  dev: boolean;
}

// Names end up in copyable commands, so anything unusual is rejected, including
// a leading "-", which a command would read as an option.
const NAME = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i;

const record = z.record(z.string(), z.unknown()).catch({});
const manifestSchema = z.object({
  dependencies: record.default({}),
  devDependencies: record.default({}),
});
const lockEntry = z.object({ version: z.string() });
const lockSchema = z.object({
  packages: record.optional(), // lockfile versions 2 and 3
  dependencies: record.optional(), // lockfile version 1
});

function lockedVersion(lock: unknown, alias: string): string | undefined {
  const parsed = lockSchema.safeParse(lock);
  if (!parsed.success) return undefined;
  const entry = lockEntry.safeParse(
    parsed.data.packages?.[`node_modules/${alias}`] ?? parsed.data.dependencies?.[alias],
  );
  if (!entry.success) return undefined;
  // Version 1 writes aliases as "npm:name@1.2.3".
  const version = entry.data.version.replace(/^npm:.*@/, '');
  return semver.valid(version) ?? undefined;
}

export function readDependencies(
  manifest: unknown,
  lock?: unknown,
): { dependencies: Dependency[]; skipped: string[] } {
  const parsed = manifestSchema.parse(manifest);
  const dependencies: Dependency[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();

  for (const [group, dev] of [
    [parsed.dependencies, false],
    [parsed.devDependencies, true],
  ] as const) {
    for (const [alias, value] of Object.entries(group)) {
      if (seen.has(alias)) continue;
      seen.add(alias);

      let name = alias;
      let range = typeof value === 'string' ? value.trim() : '';
      const aliased = /^npm:(@?[^@]+)(?:@(.*))?$/.exec(range);
      if (aliased) {
        name = aliased[1]!;
        range = aliased[2] ?? '';
      }
      // Local folders, git repositories and web addresses are not on the registry.
      const registry = typeof value === 'string' && !/[:/\\]/.test(range);
      if (!registry || !NAME.test(name) || !NAME.test(alias)) {
        skipped.push(alias.slice(0, 100));
        continue;
      }
      dependencies.push({
        name,
        alias,
        range,
        locked: lockedVersion(lock, alias),
        dev,
      });
    }
  }
  return { dependencies, skipped };
}

/**
 * The locked version, otherwise the lowest published version that satisfies the
 * range. Words such as "latest" mean the latest version.
 */
export function resolveVersion(
  dependency: Pick<Dependency, 'range' | 'locked'>,
  published: readonly string[],
  latest: string,
): string | null {
  if (dependency.locked) return dependency.locked;
  if (semver.validRange(dependency.range) === null) {
    return /^[a-z][\w.-]*$/i.test(dependency.range) ? latest : null;
  }
  if (['', '*', 'x'].includes(dependency.range)) return latest;
  return semver.minSatisfying([...published], dependency.range);
}
