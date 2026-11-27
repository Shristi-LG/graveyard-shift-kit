import 'dotenv/config'; // reads .env from the repo root, where npm scripts run
import { join } from 'node:path';
import { connectDatabase, createShiftServer } from '@gsk/server';

const port = Number(process.env.PORT) || 3000;

const app = createShiftServer({
  name: 'gravedigger',
  publicBaseUrl: process.env.PUBLIC_BASE_URL,
  // This folder exists next to the bundled server after `npm run build`.
  clientDir: join(import.meta.dirname, 'client'),
});

app.listen(port, (error) => {
  if (error) throw error;
  console.info(`[server] Gravedigger running on http://localhost:${port}`);
});

void connectDatabase(process.env.MONGODB_URI, process.env.DB_NAME || 'gravedigger');
