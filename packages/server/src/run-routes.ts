import { reportMarkdown, type Run, type Runner, type Store } from '@gsk/core';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { notFound } from './errors';
import { streamRun } from './stream';

/** A run as the API shows it; the log is read through the stream. */
export function publicRun({ log: _log, ...run }: Run) {
  return run;
}

const findingsQuery = z.object({
  severity: z.enum(['whisper', 'omen', 'doom']).optional(),
});

export function runRoutes({
  store,
  runner,
  startLimiter,
}: {
  store: Store;
  runner: Runner;
  startLimiter: RequestHandler;
}): Router {
  const router = Router();

  const loadRun = async (id: string) => {
    const run = await store.getRun(id);
    if (!run) throw notFound('Run');
    return run;
  };

  router.post('/', startLimiter, async (req, res) => {
    const run = await runner.start(req.body);
    res.status(202).json({ runId: run.id });
  });

  router.get('/:id', async (req, res) => {
    res.json(publicRun(await loadRun(req.params.id as string)));
  });

  router.get('/:id/stream', streamRun(store, runner));

  router.get('/:id/findings', async (req, res) => {
    const { severity } = findingsQuery.parse(req.query);
    const run = await loadRun(req.params.id as string);
    res.json({ findings: await store.getFindings(run.id, severity) });
  });

  router.get('/:id/report.md', async (req, res) => {
    const run = await loadRun(req.params.id as string);
    const findings = await store.getFindings(run.id);
    res.type('text/markdown').send(reportMarkdown(run, findings));
  });

  return router;
}
