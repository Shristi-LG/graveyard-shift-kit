import type { Severity } from '@gsk/core';

export interface Grave {
  name: string;
  version: string;
  status: 'Dead' | 'Cursed' | 'Zombie' | 'Ghost';
  severity: Severity;
  score: number;
  epitaph: string;
  fix: string;
}

// Invented packages, used to show the design and rehearse a run until real digging exists.
export const SAMPLE_GRAVES: Grave[] = [
  {
    name: 'moldy-request',
    version: '2.1.0',
    status: 'Dead',
    severity: 'doom',
    score: 85,
    epitaph: 'Deprecated by its author, with no new release in over two years.',
    fix: 'npm uninstall moldy-request',
  },
  {
    name: 'hex-parser',
    version: '0.9.4',
    status: 'Cursed',
    severity: 'doom',
    score: 50,
    epitaph: 'This version has a known high-severity vulnerability.',
    fix: 'npm install hex-parser@1.0.2',
  },
  {
    name: 'old-lantern',
    version: '3.0.1',
    status: 'Zombie',
    severity: 'omen',
    score: 25,
    epitaph: 'Still installed, but nothing new has been released in 24 months.',
    fix: 'npm view old-lantern time',
  },
  {
    name: 'pale-dates',
    version: '4.2.0',
    status: 'Ghost',
    severity: 'whisper',
    score: 5,
    epitaph: 'One major version behind the latest release.',
    fix: 'npm install pale-dates@5',
  },
];

export const SAMPLE_TOTAL_CHECKED = 7;

/** Average score of every checked package; healthy ones count as 0. */
export const SAMPLE_SCORE = Math.round(
  SAMPLE_GRAVES.reduce((sum, grave) => sum + grave.score, 0) / SAMPLE_TOTAL_CHECKED,
);

/** The only repository the rehearsal accepts. */
export const SAMPLE_REPO = 'sample/graveyard';
