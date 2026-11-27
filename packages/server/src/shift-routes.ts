import { randomUUID } from 'node:crypto';
import {
  DEFAULT_SCHEDULE,
  isDiscordWebhook,
  isDue,
  isValidSchedule,
  type Notifier,
  type Runner,
  type Shift,
  type ShiftAppDefinition,
  type Store,
} from '@gsk/core';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError, notFound } from './errors';
import { publicRun } from './run-routes';
import {
  isOwnerKey,
  newOwnerKey,
  requireOwnerHash,
  secretsMatch,
  sha256,
} from './security';

const MAX_SHIFTS_PER_OWNER = 20;

const webhook = z
  .string()
  .max(300)
  .refine(isDiscordWebhook, 'Must be a Discord webhook address');

const createBody = z.strictObject({
  name: z.string().trim().min(1).max(80),
  target: z.unknown(),
  schedule: z
    .string()
    .max(100)
    .refine(isValidSchedule, 'Must be a five-field cron expression, at most hourly')
    .default(DEFAULT_SCHEDULE),
  notify: z.strictObject({ discordWebhook: webhook.optional() }).default({}),
});

const updateBody = z.strictObject({
  active: z.boolean().optional(),
  // null removes the saved webhook.
  notify: z.strictObject({ discordWebhook: webhook.nullable() }).optional(),
});

/** A webhook address works like a password, so the API never returns it. */
function publicShift({ ownerHash: _ownerHash, notify, ...shift }: Shift) {
  return { ...shift, notify: { discord: Boolean(notify.discordWebhook) } };
}

export function shiftRoutes({
  app,
  store,
  writeLimiter,
  publicBaseUrl,
  webhookNotifier,
}: {
  app: ShiftAppDefinition<unknown>;
  store: Store;
  writeLimiter: RequestHandler;
  publicBaseUrl: string;
  webhookNotifier: (url: string) => Notifier;
}): Router {
  const router = Router();

  /** Someone else's shift looks the same as a missing one. */
  const ownShift = async (req: Request) => {
    const ownerHash = requireOwnerHash(req);
    const shift = await store.getShift(req.params.id as string);
    if (!shift || shift.ownerHash !== ownerHash) throw notFound('Shift');
    return shift;
  };

  router.post('/', writeLimiter, async (req, res) => {
    const body = createBody.parse(req.body);
    const target = app.targetSchema.parse(body.target);
    const given = req.get('x-owner-key');
    const ownerKey = given && isOwnerKey(given) ? given : newOwnerKey();
    const ownerHash = sha256(ownerKey);

    if ((await store.listShifts(ownerHash)).length >= MAX_SHIFTS_PER_OWNER) {
      throw new HttpError(409, 'SHIFT_LIMIT', 'You have reached the limit of watches');
    }
    const shift: Shift = {
      id: randomUUID(),
      app: app.name,
      name: body.name,
      ownerHash,
      target,
      schedule: body.schedule,
      notify: body.notify,
      active: true,
      createdAt: new Date(),
    };
    await store.createShift(shift);
    res.status(201).json({ shift: publicShift(shift), ownerKey });
  });

  router.get('/', async (req, res) => {
    const shifts = await store.listShifts(requireOwnerHash(req));
    res.json({ shifts: shifts.map(publicShift) });
  });

  router.patch('/:id', async (req, res) => {
    const shift = await ownShift(req);
    const body = updateBody.parse(req.body);
    const patch: Pick<Partial<Shift>, 'active' | 'notify'> = {};
    if (body.active !== undefined) patch.active = body.active;
    if (body.notify) {
      patch.notify = {
        discordWebhook: body.notify.discordWebhook ?? undefined,
      };
    }
    await store.updateShift(shift.id, patch);
    res.json({ shift: publicShift({ ...shift, ...patch }) });
  });

  router.delete('/:id', async (req, res) => {
    const shift = await ownShift(req);
    await store.deleteShift(shift.id);
    res.status(204).end();
  });

  router.get('/:id/runs', async (req, res) => {
    const shift = await ownShift(req);
    const runs = await store.listRuns(shift.id, 30);
    res.json({ runs: runs.map(publicRun) });
  });

  router.post('/:id/test-notify', writeLimiter, async (req, res) => {
    const shift = await ownShift(req);
    const url = shift.notify.discordWebhook;
    if (!url) {
      throw new HttpError(400, 'NO_WEBHOOK', 'This watch has no Discord webhook');
    }
    try {
      await webhookNotifier(url).send({
        app: app.name,
        shiftName: `${shift.name} (test)`,
        runId: 'test',
        summary: { doom: 0, omen: 0, whisper: 0 },
        newFindings: [],
        url: publicBaseUrl,
      });
    } catch {
      throw new HttpError(502, 'NOTIFY_FAILED', 'The test message could not be sent');
    }
    res.json({ sent: true });
  });

  return router;
}

/** Called by a scheduler: starts every shift that is due. */
export function cronRoute({
  store,
  runner,
  cronSecret,
}: {
  store: Store;
  runner: Runner;
  cronSecret: string | undefined;
}): RequestHandler {
  return async (req, res) => {
    if (!cronSecret) {
      throw new HttpError(503, 'CRON_DISABLED', 'CRON_SECRET is not set');
    }
    if (!secretsMatch(req.get('x-cron-secret') ?? '', cronSecret)) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Wrong cron secret');
    }
    const now = new Date();
    const runIds: string[] = [];
    let failed = 0;
    for (const shift of await store.listActiveShifts()) {
      // One broken shift must not stop the others.
      try {
        if (!isDue(shift, now)) continue;
        if (!(await store.claimShift(shift.id, shift.lastRunAt, now))) continue;
        runIds.push((await runner.start(shift.target, { shift })).id);
      } catch (error) {
        failed += 1;
        console.error(`[cron] Shift ${shift.id} did not start:`, error);
      }
    }
    res.status(202).json({ started: runIds.length, failed, runIds });
  };
}
