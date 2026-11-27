import 'dotenv/config'; // reads .env from the repo root, where npm scripts run
import { join } from 'node:path';
import { startShiftServer } from '@gsk/server';
import { createRehearsalApp } from './rehearsal';

await startShiftServer(createRehearsalApp(), {
  // This folder exists next to the bundled server after `npm run build`.
  clientDir: join(import.meta.dirname, 'client'),
});
