import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { GSK_VERSION, type HealthResponse } from '@gsk/core';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';

export interface ShiftServerOptions {
  name: string;
  /** Only this origin may call the API from another site. */
  publicBaseUrl?: string;
  /** Folder holding the built client. Served only if it contains index.html. */
  clientDir?: string;
  /** Overridable so tests don't need a database. */
  isDbConnected?: () => boolean;
}

export function createShiftServer({
  name,
  publicBaseUrl = 'http://localhost:3000',
  clientDir,
  isDbConnected = () => mongoose.connection.readyState === 1,
}: ShiftServerOptions): express.Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: publicBaseUrl }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      app: name,
      db: isDbConnected() ? 'connected' : 'disconnected',
      version: GSK_VERSION,
    };
    res.json(body);
  });

  app.use('/api', (_req, res) => {
    res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: 'API route not found' } });
  });

  if (clientDir && existsSync(join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    // Any other page request gets the single-page app.
    app.get(/.*/, (_req, res) => res.sendFile('index.html', { root: clientDir }));
  }

  // Keep every error in the same JSON shape and never leak stack traces.
  const handleError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error:
        status >= 500
          ? { code: 'INTERNAL', message: 'Something went wrong' }
          : { code: 'BAD_REQUEST', message: 'The request could not be read' },
    });
  };
  app.use(handleError);

  return app;
}

/** Connects in the background; the app keeps working without a database. */
export async function connectDatabase(uri: string | undefined, dbName: string) {
  if (!uri) {
    console.warn('[db] MONGODB_URI not set; running without a database');
    return;
  }
  try {
    await mongoose.connect(uri, { dbName });
    console.info('[db] Connected to MongoDB');
  } catch (err) {
    // Log only the message: the full error can include connection details.
    console.warn('[db] Connection failed:', err instanceof Error ? err.message : err);
  }
}
