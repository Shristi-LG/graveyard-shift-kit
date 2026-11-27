import 'dotenv/config'; // reads .env from the repo root, where npm scripts run
import { join } from 'node:path';
import { startShiftServer } from '@gsk/server';
import { createGravedigger } from './investigators';

const app = createGravedigger({ githubToken: process.env.GITHUB_TOKEN || undefined });

await startShiftServer(app, {
  // This folder exists next to the bundled server after `npm run build`.
  clientDir: join(import.meta.dirname, 'client'),
});
