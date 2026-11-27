import type { Grave } from './graves';
import type { Signal } from '../../shared/report-types';

type Input = Pick<
  Grave,
  'name' | 'version' | 'latest' | 'status' | 'severity' | 'epitaph' | 'commands'
> & { signals: [Signal['kind'], number, string][] };

const grave = ({ signals, ...input }: Input): Grave => ({
  ...input,
  exact: true,
  dev: false,
  score: signals.reduce((sum, [, points]) => sum + points, 0),
  signals: signals.map(([kind, points, detail]) => ({
    kind,
    points,
    detail,
    status: input.status,
    severity: input.severity,
    url: '',
  })),
});

// Invented packages that show what a report looks like before the first dig.
export const SAMPLE_GRAVES: Grave[] = [
  grave({
    name: 'moldy-request',
    version: '2.1.0',
    latest: '2.1.0',
    status: 'Dead',
    severity: 'doom',
    epitaph: 'Deprecated by its author, with no new release in over two years.',
    commands: [],
    signals: [
      ['deprecated', 60, 'Marked deprecated on npm.'],
      ['stale', 25, 'No new release in over 24 months.'],
    ],
  }),
  grave({
    name: 'hex-parser',
    version: '0.9.4',
    latest: '1.0.2',
    status: 'Cursed',
    severity: 'doom',
    epitaph: 'This version has a known high-severity vulnerability.',
    commands: ['npm install hex-parser@1.0.2'],
    signals: [['vulnerable', 50, 'One known high-severity vulnerability.']],
  }),
  grave({
    name: 'old-lantern',
    version: '3.0.1',
    latest: '3.0.1',
    status: 'Zombie',
    severity: 'omen',
    epitaph: 'Still installed, but nothing new has been released in 24 months.',
    commands: [],
    signals: [['stale', 25, 'No new release in over 24 months.']],
  }),
  grave({
    name: 'pale-dates',
    version: '4.2.0',
    latest: '5.0.0',
    status: 'Ghost',
    severity: 'whisper',
    epitaph: 'One major version behind the latest release.',
    commands: ['npm install pale-dates@5.0.0'],
    signals: [['outdated', 5, 'One major version behind.']],
  }),
];

export const SAMPLE_CHECKED = 7;

export const SAMPLE_SCORE = Math.round(
  SAMPLE_GRAVES.reduce((sum, g) => sum + g.score, 0) / SAMPLE_CHECKED,
);
