import { describe, expect, it } from 'vitest';
import { findSignals, fixCommands, type Facts } from '../server/investigators/classify';
import { readDependencies } from '../server/investigators/manifest';
import { githubRepoFrom, toVulnerability } from '../server/investigators/sources';
import { parseRepo, targetSchema } from '../server/investigators/target';

describe('parseRepo', () => {
  it.each([
    'expressjs/express',
    ' https://github.com/expressjs/express ',
    'github.com/expressjs/express.git',
    'https://www.github.com/expressjs/express/?tab=readme',
  ])('reads %s', (input) => {
    expect(parseRepo(input)).toBe('expressjs/express');
  });

  it.each([
    '',
    'express',
    'a/b/c',
    '../etc',
    'a/..',
    'https://gitlab.com/a/b',
    'https://evil.test/github.com/a/b',
    'a/b c',
  ])('rejects "%s"', (input) => {
    expect(parseRepo(input)).toBeNull();
  });

  it('rejects a branch that climbs out of the repository', () => {
    expect(targetSchema.safeParse({ repo: 'a/b', branch: '../x' }).success).toBe(false);
  });
});

describe('readDependencies', () => {
  const manifest = {
    dependencies: {
      plain: '^1.0.0',
      renamed: 'npm:@scope/real@^2.0.0',
      local: 'file:../local',
      git: 'github:a/b',
      work: 'workspace:*',
      '-g': '1.0.0',
      'bad name;rm': '1.0.0',
    },
    devDependencies: { tool: '~3.0.0', plain: '^9.0.0' },
  };

  it('separates registry packages from the rest', () => {
    const { dependencies, skipped } = readDependencies(manifest);
    expect(dependencies.map((d) => [d.alias, d.name, d.range, d.dev])).toEqual([
      ['plain', 'plain', '^1.0.0', false],
      ['renamed', '@scope/real', '^2.0.0', false],
      ['tool', 'tool', '~3.0.0', true],
    ]);
    expect(skipped).toEqual(['local', 'git', 'work', '-g', 'bad name;rm']);
  });

  it.each([
    [{ packages: { 'node_modules/plain': { version: '1.4.0' } } }, '1.4.0'],
    [{ dependencies: { plain: { version: '1.2.0' } } }, '1.2.0'],
    [{ packages: { 'node_modules/plain': { version: 'file:x' } } }, undefined],
    ['not a lockfile', undefined],
  ])('reads locked versions from %j', (lock, expected) => {
    expect(readDependencies(manifest, lock).dependencies[0]!.locked).toBe(expected);
  });

  it('copes with a package.json without dependencies', () => {
    expect(readDependencies({ name: 'x' }).dependencies).toEqual([]);
  });
});

describe('githubRepoFrom', () => {
  it.each([
    'git+https://github.com/a/b.git',
    'git://github.com/a/b',
    'git@github.com:a/b.git',
    'github:a/b',
    'a/b',
    'https://github.com/a/b/tree/main/packages/c',
  ])('reads %s', (value) => {
    expect(githubRepoFrom(value)).toBe('a/b');
  });

  it.each([undefined, '', 'https://gitlab.com/a/b'])('ignores %s', (value) => {
    expect(githubRepoFrom(value)).toBeUndefined();
  });
});

describe('toVulnerability', () => {
  const advisory = {
    id: 'GHSA-1',
    summary: 'Bad',
    database_specific: { severity: 'MODERATE' },
    affected: [
      {
        package: { name: 'pkg', ecosystem: 'npm' },
        ranges: [
          { type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.5.0' }] },
          { type: 'SEMVER', events: [{ introduced: '2.0.0' }, { fixed: '2.3.0' }] },
        ],
      },
    ],
  };

  it.each([
    ['1.0.0', '1.5.0'],
    ['2.1.0', '2.3.0'],
  ])('finds the fix on the same release line as %s', (version, fixed) => {
    expect(toVulnerability(advisory, 'pkg', version)).toMatchObject({
      level: 'moderate',
      fixed,
    });
  });

  it('ignores withdrawn advisories', () => {
    expect(
      toVulnerability({ ...advisory, withdrawn: '2026-01-01' }, 'pkg', '1.0.0'),
    ).toBeNull();
  });

  it('treats a malicious package report as critical', () => {
    expect(toVulnerability({ id: 'MAL-1' }, 'pkg', '1.0.0')?.level).toBe('critical');
  });
});

describe('fixCommands', () => {
  const facts: Facts = {
    name: 'pkg',
    version: '1.0.0',
    latest: '3.0.0',
    vulnerabilities: [{ id: 'a', level: 'high', summary: 's', fixed: '1.5.0' }],
  };
  const project = { alias: 'pkg', dev: false };

  it('suggests the smallest version that fixes everything', () => {
    expect(fixCommands(facts, project)).toEqual(['npm install pkg@1.5.0']);
  });

  it('keeps development packages and aliases as they were', () => {
    expect(fixCommands(facts, { alias: 'old', dev: true })).toEqual([
      'npm install old@npm:pkg@1.5.0 --save-dev',
    ]);
  });

  it('suggests nothing when upgrading cannot help', () => {
    expect(
      fixCommands({ ...facts, version: '3.0.0', vulnerabilities: [] }, project),
    ).toEqual([]);
    expect(
      fixCommands(
        { ...facts, vulnerabilities: [], deprecated: 'x', latestDeprecated: true },
        project,
      ),
    ).toEqual([]);
  });
});

describe('signal wording', () => {
  it('keeps outside text intact and ends each sentence', () => {
    const signals = findSignals(
      {
        name: 'pkg',
        version: '1.0.0',
        latest: '1.0.0',
        deprecated: 'Sunset:  this\nis sass',
        vulnerabilities: [{ id: 'a', level: 'high', summary: 'Lets sessions pass!' }],
      },
      new Date(),
    );
    expect(signals.map((s) => s.detail)).toEqual([
      'Version 1.0.0 is marked deprecated on npm: Sunset: this is sass.',
      '1 known vulnerability; the worst is high: Lets sessions pass!',
    ]);
  });
});
