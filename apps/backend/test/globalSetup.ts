import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { TEST_DATABASE_URL } from './helpers.ts';

/** Applies migrations to the test database once per run. Tests use real PostgreSQL, never a mock. */
export default async function setup(): Promise<void> {
  const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await migrate(drizzle(pool), { migrationsFolder: join(import.meta.dirname, '..', 'drizzle') });
  } catch (e) {
    throw new Error(
      `Cannot prepare the test database at ${TEST_DATABASE_URL}. Is PostgreSQL running ` +
        `(pnpm run bootstrap)?\n${(e as Error).message}`,
      { cause: e },
    );
  } finally {
    await pool.end();
  }
}
