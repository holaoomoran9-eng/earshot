import { PURGE_INTERVAL_MS } from '@earshot/protocol';
import { buildApp } from './app.ts';
import { systemClock } from './clock.ts';
import { loadConfig } from './config.ts';
import { createDb } from './db/client.ts';
import { purge } from './jobs/purge.ts';

const config = loadConfig();
const { db, pool } = createDb(config.DATABASE_URL);
const app = await buildApp({ config, db });
await app.listen({ port: config.PORT, host: '0.0.0.0' });

const runPurge = () =>
  purge(db, systemClock.now())
    .then((counts) => app.log.info({ counts }, 'purge'))
    .catch((e: unknown) => app.log.error({ errName: (e as Error).name }, 'purge failed'));
void runPurge();
const timer = setInterval(runPurge, PURGE_INTERVAL_MS);
timer.unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    clearInterval(timer);
    void app
      .close()
      .then(() => pool.end())
      .then(() => process.exit(0));
  });
}
