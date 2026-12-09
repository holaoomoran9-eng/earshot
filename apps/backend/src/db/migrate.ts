import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');

const migrationsFolder = join(import.meta.dirname, '..', '..', 'drizzle');
if (!existsSync(join(migrationsFolder, 'meta', '_journal.json'))) {
  console.log('No migrations yet.');
  process.exit(0);
}

const pool = new pg.Pool({ connectionString: url });
try {
  await migrate(drizzle(pool), { migrationsFolder });
  console.log('Migrations applied.');
} finally {
  await pool.end();
}
