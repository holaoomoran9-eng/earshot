import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { plays } from '../src/db/schema.ts';
import {
  MIN,
  T0,
  call,
  encounter,
  iso,
  play,
  register,
  resolve,
  sightingAt,
  tokensOf,
  useHarness,
} from './helpers.ts';

const h = useHarness();

async function setMatchStatus(status: 'pending' | 'unmatched') {
  await h.db
    .update(plays)
    .set({ matchStatus: status })
    .where(sql`true`);
}

describe('resolve rules, in order (SPEC §7)', () => {
  it('1. expired: unknown token', async () => {
    const b = await register(h);
    expect(await resolve(h, b, [{ token: 'ffffffffffffffffffff', seenAt: iso(T0) }])).toEqual([
      { status: 'expired' },
    ]);
  });

  it('1. expired: resolve window closed (2 h after the slot ends)', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    const s = sightingAt(aTokens, T0);
    // Slot 12:00–12:15 ends at 12:15; the window closes at 14:15.
    h.clock.set(Date.UTC(2026, 11, 9, 14, 15, 1));
    expect(await resolve(h, b, [s])).toEqual([{ status: 'expired' }]);
  });

  it('1. expired: seenAt outside the token slot by more than 60 s; inside tolerance resolves', async () => {
    const a = await register(h);
    const b = await register(h);
    const c = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    h.clock.advance(15 * MIN);
    await play(h, a);
    const first = aTokens[0]!; // 12:00–12:15
    const late = Date.parse(first.validTo) + 61_000;
    expect(await resolve(h, b, [{ token: first.token, seenAt: iso(late) }])).toEqual([
      { status: 'expired' },
    ]);
    const tolerated = Date.parse(first.validTo) + 59_000;
    const [r] = await resolve(h, c, [{ token: first.token, seenAt: iso(tolerated) }]);
    expect(r?.status).toBe('ok');
  });

  it('2. none: the caller’s own token', async () => {
    const a = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    expect(await resolve(h, a, [sightingAt(aTokens, T0)])).toEqual([{ status: 'none' }]);
  });

  it('2. none: a block in either direction', async () => {
    const { a, b, ref } = await encounter(h);
    const bTokens = await tokensOf(h, b);
    await play(h, b, 'Other', 'Band');
    await call(h, 'POST', '/v1/blocks', { secret: b, body: { encounterRef: ref } });
    const aTokens = await tokensOf(h, a);
    h.clock.advance(15 * MIN); // a new slot, so dedupe does not answer first
    await play(h, a);
    await play(h, b, 'Other', 'Band');
    const now = h.clock.now().getTime();
    expect(await resolve(h, b, [sightingAt(aTokens, now)])).toEqual([{ status: 'none' }]);
    expect(await resolve(h, a, [sightingAt(bTokens, now)])).toEqual([{ status: 'none' }]);
  });

  it('3. duplicate: the caller already got a final answer for this token', async () => {
    const { b, aTokens } = await encounter(h);
    expect(await resolve(h, b, [sightingAt(aTokens, T0)])).toEqual([{ status: 'duplicate' }]);
  });

  it('3. duplicate is per observer: another device still resolves the token', async () => {
    const { aTokens } = await encounter(h);
    const c = await register(h);
    const [r] = await resolve(h, c, [sightingAt(aTokens, T0)]);
    expect(r?.status).toBe('ok');
  });

  it('4. none: no play covers seenAt', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    expect(await resolve(h, b, [sightingAt(aTokens, T0)])).toEqual([{ status: 'none' }]);
  });

  it('4. none: after the play ended (beyond 60 s tolerance)', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    h.clock.advance(MIN);
    await call(h, 'DELETE', '/v1/now-playing', { secret: a });
    const seen = h.clock.now().getTime() + 2 * MIN;
    h.clock.advance(3 * MIN);
    expect(await resolve(h, b, [sightingAt(aTokens, seen)])).toEqual([{ status: 'none' }]);
  });

  it('4. none: an open play that timed out 12 minutes after its last refresh', async () => {
    const a = await register(h);
    const b = await register(h);
    const c = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a); // refreshed at 12:03:10
    const inside = T0 + 12 * MIN; // exactly at the timeout: still covered
    const outside = T0 + 14 * MIN; // past timeout + 60 s tolerance
    h.clock.advance(20 * MIN);
    expect((await resolve(h, b, [sightingAt(aTokens, outside)]))[0]).toEqual({ status: 'none' });
    expect((await resolve(h, c, [sightingAt(aTokens, inside)]))[0]?.status).toBe('ok');
  });

  it('5. pending: catalogue lookup still running, and it is retried', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    await setMatchStatus('pending');
    const s = sightingAt(aTokens, T0);
    expect(await resolve(h, b, [s])).toEqual([{ status: 'pending' }]);
    // Pending is not final: the same sighting resolves once the lookup finishes.
    await h.db
      .update(plays)
      .set({ matchStatus: 'passthrough' })
      .where(sql`true`);
    expect((await resolve(h, b, [s]))[0]?.status).toBe('ok');
  });

  it('6. none: the play did not match the catalogue', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    await setMatchStatus('unmatched');
    expect(await resolve(h, b, [sightingAt(aTokens, T0)])).toEqual([{ status: 'none' }]);
  });

  it('7. ok, with the play selected by seenAt among several', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    const at = (hh: number, mm: number) => Date.UTC(2026, 11, 9, hh, mm);
    h.clock.set(at(12, 3));
    await play(h, a, 'One', 'A');
    h.clock.set(at(12, 20));
    await play(h, a, 'Two', 'A');
    h.clock.set(at(12, 40));
    await play(h, a, 'Three', 'A');
    h.clock.set(at(12, 45));
    const results = await resolve(h, b, [
      sightingAt(aTokens, at(12, 10)),
      sightingAt(aTokens, at(12, 25)),
      sightingAt(aTokens, at(12, 42)),
    ]);
    expect(results.map((r) => (r.track as { title: string } | undefined)?.title)).toEqual([
      'One',
      'Two',
      'Three',
    ]);
  });
});

describe('reach (SPEC §7)', () => {
  it('counts each observer once per day', async () => {
    const a = await register(h);
    const b = await register(h);
    const c = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    await resolve(h, b, [sightingAt(aTokens, T0)]);
    h.clock.advance(15 * MIN);
    await play(h, a);
    await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    await resolve(h, c, [sightingAt(aTokens, h.clock.now().getTime())]);
    const inbox = (await call(h, 'GET', '/v1/inbox', { secret: a })).json<{
      reachedToday: number;
    }>();
    expect(inbox.reachedToday).toBe(2);
  });

  it('starts again on the next UTC day', async () => {
    const a = await register(h);
    const b = await register(h);
    h.clock.set(Date.UTC(2026, 11, 9, 23, 50));
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    h.clock.set(Date.UTC(2026, 11, 10, 0, 5));
    await play(h, a);
    await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    const inbox = (await call(h, 'GET', '/v1/inbox', { secret: a })).json<{
      reachedToday: number;
    }>();
    expect(inbox.reachedToday).toBe(1);
  });
});
