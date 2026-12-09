import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { sql } from 'drizzle-orm';
import { afterAll, beforeEach } from 'vitest';
import { buildApp } from '../src/app.ts';
import { FakeClock } from '../src/clock.ts';
import type { Config } from '../src/config.ts';
import { type Db, createDb } from '../src/db/client.ts';
import type { AttestationVerifier } from '../src/services/attestation.ts';
import type { Catalog } from '../src/services/catalog.ts';
import { MemoryRateLimiter } from '../src/services/rateLimit.ts';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://earshot:earshot@localhost:5432/earshot_test';

export const TEST_MB_USER_AGENT = 'Earshot/0.0.0-test ( test@example.invalid )';

export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    DATABASE_URL: TEST_DATABASE_URL,
    PORT: 0,
    NODE_ENV: 'test',
    ENCOUNTER_REF_KEY: Buffer.alloc(32, 1).toString('base64'),
    DEDUPE_KEY: Buffer.alloc(32, 2).toString('base64'),
    CATALOG_MODE: 'passthrough',
    ATTESTATION_REQUIRED: false,
    APP_ATTEST_ENVIRONMENT: 'production',
    ...overrides,
  };
}

/** 2026-12-09 12:03:10 UTC: 3 min 10 s into the 12:00 slot. */
export const T0 = Date.UTC(2026, 11, 9, 12, 3, 10);
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const TABLES = [
  'dedupe_keys',
  'reach_daily',
  'reports',
  'blocks',
  'reactions',
  'plays',
  'catalog_tracks',
  'beacon_tokens',
  'devices',
];

export interface Harness {
  app: FastifyInstance;
  db: Db;
  clock: FakeClock;
  limiter: MemoryRateLimiter;
}

/**
 * One app per test file over the shared test database. Every test starts with empty tables,
 * a fresh rate limiter and the clock at T0.
 */
export function useHarness(
  options: {
    catalog?: (h: Harness) => Catalog;
    config?: Partial<Config>;
    attestation?: AttestationVerifier;
  } = {},
): Harness {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  const h = { db, clock: new FakeClock(T0) } as Harness;

  beforeEach(async () => {
    await db.execute(sql.raw(`TRUNCATE ${TABLES.join(', ')} CASCADE`));
    h.clock.set(T0);
    h.limiter = new MemoryRateLimiter();
    if (h.app) await h.app.close();
    const catalog = options.catalog?.(h);
    h.app = await buildApp({
      config: testConfig({
        ...(catalog ? { CATALOG_MODE: 'musicbrainz', MB_USER_AGENT: TEST_MB_USER_AGENT } : {}),
        ...options.config,
      }),
      db,
      clock: h.clock,
      limiter: h.limiter,
      ...(catalog ? { catalog } : {}),
      ...(options.attestation ? { attestation: options.attestation } : {}),
    });
  });
  afterAll(async () => {
    await h.app?.close();
    await pool.end();
  });
  return h;
}

export interface CallOptions {
  secret?: string;
  body?: unknown;
  query?: Record<string, string>;
  ip?: string;
}

export function call(
  h: Harness,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  opts: CallOptions = {},
): Promise<LightMyRequestResponse> {
  return h.app.inject({
    method,
    url,
    query: opts.query,
    remoteAddress: opts.ip ?? '203.0.113.7',
    headers: opts.secret ? { authorization: `Bearer ${opts.secret}` } : {},
    ...(opts.body !== undefined ? { payload: opts.body as object } : {}),
  });
}

export async function register(
  h: Harness,
  platform: 'android' | 'ios' = 'android',
): Promise<string> {
  const res = await call(h, 'POST', '/v1/devices', {
    body: { platform, appVersion: '0.1.0', ageConfirmed: true },
    ip: `198.51.100.${Math.floor(Math.random() * 250)}`,
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.body}`);
  return res.json<{ secret: string }>().secret;
}

export async function tokensOf(h: Harness, secret: string) {
  const res = await call(h, 'POST', '/v1/tokens', { secret });
  if (res.statusCode !== 200) throw new Error(`tokens failed: ${res.body}`);
  return res.json<{ tokens: { token: string; validFrom: string; validTo: string }[] }>().tokens;
}

export async function play(
  h: Harness,
  secret: string,
  title = 'Teardrop',
  artist = 'Massive Attack',
) {
  const res = await call(h, 'PUT', '/v1/now-playing', { secret, body: { title, artist } });
  if (res.statusCode !== 200) throw new Error(`play failed: ${res.body}`);
  return res.json<{ status: string }>();
}

export async function resolve(
  h: Harness,
  secret: string,
  sightings: { token: string; seenAt: string }[],
) {
  const res = await call(h, 'POST', '/v1/encounters/resolve', { secret, body: { sightings } });
  if (res.statusCode !== 200) throw new Error(`resolve failed: ${res.body}`);
  return res.json<{ results: Record<string, unknown>[] }>().results;
}

export const iso = (ms: number) => new Date(ms).toISOString();

/** A sighting of the token valid at `at`, seen at `at`. */
export function sightingAt(tokens: { token: string; validFrom: string }[], at: number) {
  const t = tokens.find(
    (k) => Date.parse(k.validFrom) <= at && at < Date.parse(k.validFrom) + 15 * MIN,
  );
  if (!t) throw new Error('no token covers that time');
  return { token: t.token, seenAt: iso(at) };
}

/** Device A plays a track; device B sees A's current token and resolves it. */
export async function encounter(h: Harness) {
  const a = await register(h);
  const b = await register(h, 'ios');
  const aTokens = await tokensOf(h, a);
  await play(h, a);
  const [result] = await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
  if (result?.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  return { a, b, aTokens, ref: result.encounterRef as string };
}
