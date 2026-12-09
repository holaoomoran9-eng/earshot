import { describe, expect, it } from 'vitest';
import {
  call,
  encounter,
  play,
  register,
  resolve,
  sightingAt,
  tokensOf,
  useHarness,
} from './helpers.ts';

const h = useHarness();

async function deviceIds(): Promise<string[]> {
  const r = await h.db.execute<{ id: string }>('select id from devices');
  return r.rows.map((x) => x.id);
}

describe('privacy rules (SPEC §10)', () => {
  it('rule 2: resolve and inbox responses contain no device id', async () => {
    const { a, b, ref, aTokens } = await encounter(h);
    await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'love' },
    });
    h.clock.advance(15 * 60_000);
    await play(h, a);
    const resolveRes = await call(h, 'POST', '/v1/encounters/resolve', {
      secret: await register(h),
      body: { sightings: [sightingAt(aTokens, h.clock.now().getTime())] },
    });
    const inboxRes = await call(h, 'GET', '/v1/inbox', { secret: a });
    const ids = await deviceIds();
    expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const body of [resolveRes.body, inboxRes.body]) {
      for (const id of ids) {
        expect(body).not.toContain(id);
        expect(body).not.toContain(id.replace(/-/g, ''));
      }
    }
    // Only these keys may appear: encounterRef and reaction id are the only identifiers.
    const inbox = inboxRes.json<{ reactions: Record<string, unknown>[] }>();
    expect(Object.keys(inbox.reactions[0]!).sort()).toEqual(['at', 'id', 'kind', 'track']);
    const [result] = resolveRes.json<{ results: Record<string, unknown>[] }>().results;
    expect(Object.keys(result!).sort()).toEqual(['encounterRef', 'status', 'track']);
  });

  it('rule 2: the encounter reference does not carry a readable device id', async () => {
    const { ref } = await encounter(h);
    const decoded = Buffer.from(ref, 'base64url').toString('latin1');
    for (const id of await deviceIds()) expect(decoded).not.toContain(id);
  });

  it('rule 3: two references for the same pair never match', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    const [first] = await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    h.clock.advance(15 * 60_000);
    await play(h, a);
    const [second] = await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    expect(first?.status).toBe('ok');
    expect(second?.status).toBe('ok');
    expect(first?.encounterRef).not.toBe(second?.encounterRef);
  });

  it('`none` never says which rule produced it', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    const own = await resolve(h, a, [sightingAt(aTokens, h.clock.now().getTime())]);
    const noPlay = await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    expect(own).toEqual(noPlay);
    expect(own).toEqual([{ status: 'none' }]);
  });

  it('rule 10: a reaction to a device the caller blocked is dropped silently', async () => {
    const { a, b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/blocks', { secret: b, body: { encounterRef: ref } });
    const res = await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'fire' },
    });
    expect(res.statusCode).toBe(204);
    const inbox = (await call(h, 'GET', '/v1/inbox', { secret: a })).json<{
      reactions: unknown[];
    }>();
    expect(inbox.reactions).toHaveLength(0);
  });

  it('rule 10: a reaction to a device that blocked the caller is dropped, with 204', async () => {
    // B sees A; A then blocks B through its own encounter with B.
    const { a, b, ref } = await encounter(h);
    const bTokens = await tokensOf(h, b);
    await play(h, b, 'Other', 'Band');
    const [aSeesB] = await resolve(h, a, [sightingAt(bTokens, h.clock.now().getTime())]);
    await call(h, 'POST', '/v1/blocks', {
      secret: a,
      body: { encounterRef: aSeesB?.encounterRef },
    });
    const res = await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'love' },
    });
    expect(res.statusCode).toBe(204);
    const r = await h.db.execute<{ n: number }>('select count(*)::int as n from reactions');
    expect(r.rows[0]?.n).toBe(0);
  });

  it('rule 11: one reference accepts one reaction', async () => {
    const { a, b, ref } = await encounter(h);
    for (const kind of ['love', 'fire', 'wave']) {
      const res = await call(h, 'POST', '/v1/reactions', {
        secret: b,
        body: { encounterRef: ref, kind },
      });
      expect(res.statusCode).toBe(204);
    }
    const inbox = (await call(h, 'GET', '/v1/inbox', { secret: a })).json<{
      reactions: { kind: string }[];
    }>();
    expect(inbox.reactions.map((r) => r.kind)).toEqual(['love']);
  });

  it('rule 9: delete my data removes all server data for the device within the request', async () => {
    const { a, b, ref } = await encounter(h);
    await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'love' },
    });
    await call(h, 'POST', '/v1/blocks', { secret: b, body: { encounterRef: ref } });
    await call(h, 'POST', '/v1/reports', {
      secret: b,
      body: { encounterRef: ref, reason: 'other' },
    });
    expect((await call(h, 'DELETE', '/v1/devices/me', { secret: a })).statusCode).toBe(204);
    const left = await deviceIds();
    expect(left).toHaveLength(1);
    const counts = await h.db.execute<Record<string, number>>(`
      select (select count(*)::int from beacon_tokens where device_id not in (select id from devices)) as orphan_tokens,
             (select count(*)::int from plays) as plays,
             (select count(*)::int from reactions) as reactions,
             (select count(*)::int from blocks) as blocks,
             (select count(*)::int from reach_daily) as reach,
             (select count(*)::int from reports where reported_device_id is not null) as linked_reports,
             (select count(*)::int from reports) as reports`);
    expect(counts.rows[0]).toEqual({
      orphan_tokens: 0,
      plays: 0,
      reactions: 0,
      blocks: 0,
      reach: 0,
      linked_reports: 0,
      reports: 1,
    });
  });
});
