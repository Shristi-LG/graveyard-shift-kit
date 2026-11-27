import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  createOracle,
  createRunner,
  discordNotifier,
  GSK_VERSION,
  storeCache,
  type HealthResponse,
  type Notifier,
  type Oracle,
  type Runner,
  type ShiftAppDefinition,
  type Store,
} from '@gsk/core';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { handleError, notFound } from './errors';
import { runRoutes } from './run-routes';
import { limiter } from './security';
import { cronRoute, shiftRoutes } from './shift-routes';

export interface ShiftServerOptions<TTarget> {
  app: ShiftAppDefinition<TTarget>;
  store: Store;
  oracle?: Oracle;
  runner?: Runner;
  /** Only this origin may call the API from another site. */
  publicBaseUrl?: string;
  /** Folder holding the built client. Served only if it contains index.html. */
  clientDir?: string;
  cronSecret?: string;
  /** New runs allowed per IP address per minute. */
  rateLimitPerMin?: number;
  /** Number of reverse proxies in front of the server (1 on most hosts). */
  trustProxy?: number;
  isDbConnected?: () => boolean;
  webhookNotifier?: (url: string) => Notifier;
}

export function createShiftServer<TTarget>({
  app: definition,
  store,
  oracle = createOracle({ cache: storeCache(store) }),
  publicBaseUrl = 'http://localhost:3000',
  webhookNotifier = discordNotifier,
  runner = createRunner({
    app: definition,
    store,
    oracle,
    publicBaseUrl,
    webhookNotifier,
  }),
  clientDir,
  cronSecret,
  rateLimitPerMin = 5,
  trustProxy = 0,
  isDbConnected = () => false,
}: ShiftServerOptions<TTarget>): express.Express {
  const app = express();
  // Needed so rate limits see the visitor's address, not the proxy's.
  app.set('trust proxy', trustProxy);

  app.use(helmet());
  app.use(cors({ origin: publicBaseUrl }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      app: definition.name,
      db: isDbConnected() ? 'connected' : 'disconnected',
      version: GSK_VERSION,
    };
    res.json(body);
  });

  app.use(
    '/api/runs',
    runRoutes({ store, runner, startLimiter: limiter(rateLimitPerMin) }),
  );
  app.use(
    '/api/shifts',
    shiftRoutes({
      app: definition as ShiftAppDefinition<unknown>,
      store,
      writeLimiter: limiter(rateLimitPerMin),
      publicBaseUrl,
      webhookNotifier,
    }),
  );
  app.post('/api/cron/run-due', limiter(10), cronRoute({ store, runner, cronSecret }));

  app.use('/api', () => {
    throw notFound('API route');
  });

  if (clientDir && existsSync(join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    // Any other page request gets the single-page app.
    app.get(/.*/, (_req, res) => res.sendFile('index.html', { root: clientDir }));
  }

  app.use(handleError);

  return app;
}
