/** Reads the environment, picks a store and starts listening. */
import {
  createMemoryStore,
  oracleFromEnv,
  storeCache,
  type ShiftAppDefinition,
  type Store,
} from '@gsk/core';
import mongoose from 'mongoose';
import { createShiftServer } from './app';
import { createMongoStore } from './mongo-store';

/** Uses MongoDB when it is reachable, and memory otherwise. */
export async function openStore(uri: string | undefined, dbName: string): Promise<Store> {
  if (!uri) {
    console.warn('[db] MONGODB_URI not set; data is kept in memory only');
    return createMemoryStore();
  }
  try {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 8000 });
    const store = await createMongoStore(mongoose.connection);
    console.info('[db] Connected to MongoDB');
    return store;
  } catch (error) {
    // Log only the message: the full error can include connection details.
    console.warn(
      '[db] Connection failed; data is kept in memory only:',
      error instanceof Error ? error.message : error,
    );
    await mongoose.disconnect().catch(() => {});
    return createMemoryStore();
  }
}

export async function startShiftServer<TTarget>(
  app: ShiftAppDefinition<TTarget>,
  { clientDir, env = process.env }: { clientDir?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const port = Number(env.PORT) || 3000;
  const store = await openStore(env.MONGODB_URI, env.DB_NAME || app.name);
  await store.failUnfinishedRuns('The server restarted during this run');

  const server = createShiftServer({
    app,
    store,
    oracle: oracleFromEnv(env, storeCache(store)),
    publicBaseUrl: env.PUBLIC_BASE_URL || `http://localhost:${port}`,
    clientDir,
    cronSecret: env.CRON_SECRET,
    rateLimitPerMin: Number(env.RATE_LIMIT_PER_MIN) || undefined,
    trustProxy: Number(env.TRUST_PROXY) || 0,
    isDbConnected: () => mongoose.connection.readyState === 1,
  });

  return server.listen(port, (error) => {
    if (error) throw error;
    console.info(`[server] ${app.name} running on http://localhost:${port}`);
  });
}
