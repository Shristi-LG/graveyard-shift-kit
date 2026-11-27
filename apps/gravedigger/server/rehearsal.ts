/**
 * A stand-in investigator. It exercises the whole pipeline with invented data;
 * the real npm, OSV and GitHub checks will replace it.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { defineShiftApp } from '@gsk/core';
import { z } from 'zod';
import {
  SAMPLE_GRAVES,
  SAMPLE_REPO,
  SAMPLE_SCORE,
  SAMPLE_TOTAL_CHECKED,
} from '../shared/sample-graves';

export function createRehearsalApp({ delayMs = 600 } = {}) {
  return defineShiftApp({
    name: 'gravedigger',
    targetSchema: z.strictObject({
      repo: z.literal(SAMPLE_REPO, {
        error: `Real repository digging is not built yet. Use "${SAMPLE_REPO}".`,
      }),
    }),
    score: () => SAMPLE_SCORE,
    async investigator(target, ctx) {
      const pause = () => sleep(delayMs, undefined, { signal: ctx.signal });

      ctx.log(`Rehearsal dig of ${target.repo} (invented data)`);
      await pause();
      ctx.log(`Summoning ${SAMPLE_TOTAL_CHECKED} spirits...`);
      for (const grave of SAMPLE_GRAVES) {
        await pause();
        ctx.log(
          `${grave.name}@${grave.version}: ${grave.status}`,
          grave.severity === 'whisper' ? 'info' : 'warn',
        );
      }
      await pause();
      ctx.log('The remaining spirits are alive and well.');

      return SAMPLE_GRAVES.map((grave) => ({
        key: grave.name,
        severity: grave.severity,
        kinds: [grave.status.toLowerCase()],
        title: `${grave.name}@${grave.version}`,
        epitaph: grave.epitaph,
        evidence: { sample: true },
        fix: { commands: [grave.fix] },
      }));
    },
  });
}
