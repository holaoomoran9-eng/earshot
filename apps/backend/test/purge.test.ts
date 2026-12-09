import { describe, expect, it } from 'vitest';
import { catalogTracks, devices, reports } from '../src/db/schema.ts';
import { purge } from '../src/jobs/purge.ts';
import {
  DAY,
  HOUR,
  MIN,
  call,
  encounter,
  play,
  register,
  tokensOf,
  useHarness,
} from './helpers.ts';

const h = useHarness();
const SEC = 1000;

async function count(table: string, where = 'true'): Promise<number> {
  const r = await h.db.execute<{ n: number }>(
    `select count(*)::int as n from ${table} where ${where}`,
  );
  return r.rows[0]!.n;
}
const at = (ms: number) => new Date(h.clock.now().getTime() + ms);

describe('purge job enforces every retention rule (SPEC §8)', () => {
  it('devices: after 180 days without a call', async () => {
    await register(h);
    await purge(h.db, at(180 * DAY - SEC));
    expect(await count('devices')).toBe(1);
    await purge(h.db, at(180 * DAY + SEC));
    expect(await count('devices')).toBe(0);
  });

  it('devices: any authenticated call resets the 180 days', async () => {
    const s = await register(h);
    h.clock.advance(100 * DAY);
    await call(h, 'GET', '/v1/inbox', { secret: s });
    await purge(h.db, at(100 * DAY));
    expect(await count('devices')).toBe(1);
  });

  it('beacon tokens: 2 hours after valid_to', async () => {
    const s = await register(h);
    const tokens = await tokensOf(h, s);
    const firstEnd = Date.parse(tokens[0]!.validTo);
    await purge(h.db, new Date(firstEnd + 2 * HOUR - SEC));
    expect(await count('beacon_tokens')).toBe(96);
    await purge(h.db, new Date(firstEnd + 2 * HOUR + SEC));
    expect(await count('beacon_tokens')).toBe(95);
  });

  it('plays: 2 hours after ended_at', async () => {
    const s = await register(h);
    await play(h, s);
    await call(h, 'DELETE', '/v1/now-playing', { secret: s });
    await purge(h.db, at(2 * HOUR - SEC));
    expect(await count('plays')).toBe(1);
    await purge(h.db, at(2 * HOUR + SEC));
    expect(await count('plays')).toBe(0);
  });

  it('plays: an open play that timed out goes 2 hours after its 12-minute timeout', async () => {
    const s = await register(h);
    await play(h, s);
    await purge(h.db, at(12 * MIN + 2 * HOUR - SEC));
    expect(await count('plays')).toBe(1);
    await purge(h.db, at(12 * MIN + 2 * HOUR + SEC));
    expect(await count('plays')).toBe(0);
  });

  it('plays: a live play that keeps refreshing is kept', async () => {
    const s = await register(h);
    await play(h, s);
    for (let i = 0; i < 18; i++) {
      h.clock.advance(10 * MIN);
      await play(h, s);
    }
    await purge(h.db, h.clock.now());
    expect(await count('plays')).toBe(1);
  });

  it('catalog_tracks: never', async () => {
    await h.db
      .insert(catalogTracks)
      .values({ normKey: 'a\tb', status: 'unmatched', checkedAt: h.clock.now() });
    await purge(h.db, at(3650 * DAY));
    expect(await count('catalog_tracks')).toBe(1);
  });

  it('reactions: 30 days after created_at', async () => {
    const { b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'love' },
    });
    await purge(h.db, at(30 * DAY - SEC));
    expect(await count('reactions')).toBe(1);
    await purge(h.db, at(30 * DAY + SEC));
    expect(await count('reactions')).toBe(0);
  });

  it('reports: after 90 days', async () => {
    const { b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/reports', {
      secret: b,
      body: { encounterRef: ref, reason: 'other' },
    });
    // Keep both devices alive past 90 days so only the report rule applies.
    await h.db.update(devices).set({ lastSeenAt: at(90 * DAY) });
    await purge(h.db, at(90 * DAY - SEC));
    expect(await count('reports')).toBe(1);
    await purge(h.db, at(90 * DAY + SEC));
    expect(await count('reports')).toBe(0);
  });

  it('reach_daily: after 30 days', async () => {
    await encounter(h);
    expect(await count('reach_daily')).toBe(1);
    await purge(h.db, at(30 * DAY));
    expect(await count('reach_daily')).toBe(1);
    await purge(h.db, at(31 * DAY));
    expect(await count('reach_daily')).toBe(0);
  });

  it('dedupe_keys: at expires_at (token key with the resolve window, pair key after 48 h)', async () => {
    const { aTokens } = await encounter(h);
    expect(await count('dedupe_keys')).toBe(2);
    const tokenKeyExpiry = Date.parse(aTokens[0]!.validTo) + 2 * HOUR;
    await purge(h.db, new Date(tokenKeyExpiry + SEC));
    expect(await count('dedupe_keys')).toBe(1);
    await purge(h.db, at(48 * HOUR + SEC));
    expect(await count('dedupe_keys')).toBe(0);
  });

  it('blocks: go when either device is deleted', async () => {
    const { a, b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/blocks', { secret: b, body: { encounterRef: ref } });
    expect(await count('blocks')).toBe(1);
    await call(h, 'DELETE', '/v1/devices/me', { secret: a });
    expect(await count('blocks')).toBe(0);
  });

  it('deleting a device keeps reports with both device columns null', async () => {
    const { a, b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/reports', {
      secret: b,
      body: { encounterRef: ref, reason: 'offensive' },
    });
    await call(h, 'DELETE', '/v1/devices/me', { secret: a });
    await call(h, 'DELETE', '/v1/devices/me', { secret: b });
    const [r] = await h.db.select().from(reports);
    expect(r).toMatchObject({
      reporterDeviceId: null,
      reportedDeviceId: null,
      trackTitle: 'Teardrop',
      reason: 'offensive',
    });
  });

  it('leaves everything in place when nothing has expired', async () => {
    const { b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'love' },
    });
    const counts = await purge(h.db, h.clock.now());
    expect(Object.values(counts).every((n) => n === 0)).toBe(true);
    expect(await count('devices')).toBe(2);
  });
});
