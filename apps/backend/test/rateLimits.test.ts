import { describe, expect, it } from 'vitest';
import { RATE_LIMITS } from '@earshot/protocol';
import { MemoryRateLimiter } from '../src/services/rateLimit.ts';
import { type CallOptions, DAY, HOUR, call, register, useHarness } from './helpers.ts';

const h = useHarness();
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

async function expectLimited(res: {
  statusCode: number;
  headers: Record<string, unknown>;
  json: () => unknown;
}) {
  expect(res.statusCode).toBe(429);
  expect((res.json() as { error: { code: string } }).error.code).toBe('rate_limited');
  expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
}

/** `limit` calls pass (any status but 429), the next is limited, and the window resets later. */
async function checkRow(
  method: Method,
  url: string,
  limit: number,
  windowMs: number,
  opts: (i: number) => CallOptions,
) {
  for (let i = 0; i < limit; i++) {
    const res = await call(h, method, url, opts(i));
    expect(res.statusCode, `call ${i + 1}`).not.toBe(429);
  }
  await expectLimited(await call(h, method, url, opts(limit)));
  h.clock.advance(windowMs);
  expect((await call(h, method, url, opts(limit + 1))).statusCode).not.toBe(429);
}

const badRef = {
  encounterRef: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  kind: 'love',
  reason: 'other',
};

describe('rate limits (SPEC §7)', () => {
  it('POST /v1/devices: 10 per hour per IP address', async () => {
    const body = { platform: 'android', appVersion: '1', ageConfirmed: true };
    await checkRow('POST', '/v1/devices', RATE_LIMITS.registerPerIp.limit, HOUR, () => ({
      body,
      ip: '192.0.2.1',
    }));
    // Another address is unaffected.
    h.clock.set(h.clock.now().getTime() - HOUR);
    expect((await call(h, 'POST', '/v1/devices', { body, ip: '192.0.2.2' })).statusCode).toBe(201);
  });

  it('POST /v1/tokens: 30 per hour per device', async () => {
    const s = await register(h);
    await checkRow('POST', '/v1/tokens', RATE_LIMITS.tokens.limit, HOUR, () => ({ secret: s }));
    const other = await register(h);
    expect((await call(h, 'POST', '/v1/tokens', { secret: other })).statusCode).toBe(200);
  });

  it('PUT /v1/now-playing: 240 per hour per device', async () => {
    const s = await register(h);
    await checkRow('PUT', '/v1/now-playing', RATE_LIMITS.nowPlaying.limit, HOUR, () => ({
      secret: s,
      body: { title: 'T', artist: 'A' },
    }));
  });

  it('POST /v1/encounters/resolve: 120 calls per hour per device', async () => {
    const s = await register(h);
    const body = {
      sightings: [{ token: 'ffffffffffffffffffff', seenAt: h.clock.now().toISOString() }],
    };
    await checkRow('POST', '/v1/encounters/resolve', RATE_LIMITS.resolveCalls.limit, HOUR, () => ({
      secret: s,
      body,
    }));
  });

  it('POST /v1/encounters/resolve: 600 sightings per hour per device', async () => {
    const s = await register(h);
    const twenty = {
      sightings: Array.from({ length: 20 }, () => ({
        token: 'ffffffffffffffffffff',
        seenAt: h.clock.now().toISOString(),
      })),
    };
    await checkRow(
      'POST',
      '/v1/encounters/resolve',
      RATE_LIMITS.resolveSightings.limit / 20,
      HOUR,
      () => ({
        secret: s,
        body: twenty,
      }),
    );
  });

  it('POST /v1/reactions: 60 per hour per device', async () => {
    const s = await register(h);
    await checkRow('POST', '/v1/reactions', RATE_LIMITS.reactions.limit, HOUR, () => ({
      secret: s,
      body: badRef,
    }));
  });

  it('GET /v1/inbox: 60 per hour per device', async () => {
    const s = await register(h);
    await checkRow('GET', '/v1/inbox', RATE_LIMITS.inbox.limit, HOUR, () => ({ secret: s }));
  });

  it('POST /v1/blocks: 100 per day per device', async () => {
    const s = await register(h);
    await checkRow('POST', '/v1/blocks', RATE_LIMITS.blocks.limit, DAY, () => ({
      secret: s,
      body: badRef,
    }));
  });

  it('POST /v1/reports: 20 per day per device', async () => {
    const s = await register(h);
    await checkRow('POST', '/v1/reports', RATE_LIMITS.reports.limit, DAY, () => ({
      secret: s,
      body: badRef,
    }));
  });
});

describe('MemoryRateLimiter', () => {
  it('reports the seconds left in the window', () => {
    const l = new MemoryRateLimiter();
    const rule = { limit: 1, windowSeconds: 3600 };
    expect(l.consume('k', rule, 0).ok).toBe(true);
    expect(l.consume('k', rule, 1_000)).toEqual({ ok: false, retryAfterSeconds: 3599 });
    expect(l.consume('k', rule, 3_600_000).ok).toBe(true);
  });
  it('charges a cost greater than one', () => {
    const l = new MemoryRateLimiter();
    const rule = { limit: 600, windowSeconds: 3600 };
    expect(l.consume('k', rule, 0, 590).ok).toBe(true);
    expect(l.consume('k', rule, 0, 20).ok).toBe(false);
    expect(l.consume('k', rule, 0, 10).ok).toBe(true);
  });
});
