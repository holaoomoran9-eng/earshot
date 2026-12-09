import { describe, expect, it } from 'vitest';
import {
  InboxResponse,
  NowPlayingResponse,
  RegisterResponse,
  ResolveResponse,
  TOKENS_PER_REQUEST,
  TokensResponse,
} from '@earshot/protocol';
import {
  MIN,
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
const unauthorized = {
  error: { code: 'unauthorized', message: 'Missing or invalid device secret' },
};

async function expectInvalid(res: { statusCode: number; json: () => unknown }) {
  expect(res.statusCode).toBe(400);
  expect((res.json() as { error: { code: string } }).error.code).toBe('invalid_request');
}

describe('POST /v1/devices', () => {
  it('registers and returns a secret and the server time', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { platform: 'ios', appVersion: '0.1.0', ageConfirmed: true },
    });
    expect(res.statusCode).toBe(201);
    const body = RegisterResponse.parse(res.json());
    expect(Buffer.from(body.secret, 'base64url')).toHaveLength(32);
    expect(body.serverTime).toBe(h.clock.now().toISOString());
  });
  it('needs no authentication', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      secret: 'not-a-real-secret-at-all',
      body: { platform: 'android', appVersion: '1', ageConfirmed: true },
    });
    expect(res.statusCode).toBe(201);
  });
  it('rejects a missing age confirmation and unknown platforms', async () => {
    await expectInvalid(
      await call(h, 'POST', '/v1/devices', {
        body: { platform: 'android', appVersion: '1', ageConfirmed: false },
      }),
    );
    await expectInvalid(
      await call(h, 'POST', '/v1/devices', {
        body: { platform: 'web', appVersion: '1', ageConfirmed: true },
      }),
    );
    await expectInvalid(await call(h, 'POST', '/v1/devices', { body: 'nope' }));
  });
  it('stores only the hash of the secret', async () => {
    const secret = await register(h);
    const rows = await h.db.execute<{ secret_hash: Buffer }>('select secret_hash from devices');
    expect(rows.rows[0]?.secret_hash.equals(Buffer.from(secret))).toBe(false);
    expect(rows.rows[0]?.secret_hash).toHaveLength(32);
  });
});

describe('authentication', () => {
  const authed: ['GET' | 'POST' | 'PUT' | 'DELETE', string][] = [
    ['DELETE', '/v1/devices/me'],
    ['POST', '/v1/tokens'],
    ['PUT', '/v1/now-playing'],
    ['DELETE', '/v1/now-playing'],
    ['POST', '/v1/encounters/resolve'],
    ['POST', '/v1/reactions'],
    ['GET', '/v1/inbox'],
    ['POST', '/v1/blocks'],
    ['POST', '/v1/reports'],
  ];
  for (const [method, url] of authed) {
    it(`${method} ${url} rejects a missing or unknown secret`, async () => {
      const missing = await call(h, method, url);
      expect(missing.statusCode).toBe(401);
      expect(missing.json()).toEqual(unauthorized);
      const unknown = await call(h, method, url, { secret: 'A'.repeat(43) });
      expect(unknown.statusCode).toBe(401);
    });
  }
});

describe('DELETE /v1/devices/me', () => {
  it('deletes the device; its secret stops working', async () => {
    const s = await register(h);
    expect((await call(h, 'DELETE', '/v1/devices/me', { secret: s })).statusCode).toBe(204);
    expect((await call(h, 'POST', '/v1/tokens', { secret: s })).statusCode).toBe(401);
  });
});

describe('POST /v1/tokens', () => {
  it('issues 96 consecutive 15-minute slots from the current one', async () => {
    const s = await register(h);
    const res = await call(h, 'POST', '/v1/tokens', { secret: s });
    expect(res.statusCode).toBe(200);
    const { tokens, serverTime } = TokensResponse.parse(res.json());
    expect(serverTime).toBe(h.clock.now().toISOString());
    expect(tokens).toHaveLength(TOKENS_PER_REQUEST);
    expect(tokens[0]?.validFrom).toBe('2026-12-09T12:00:00.000Z');
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]!;
      expect(Date.parse(t.validTo) - Date.parse(t.validFrom)).toBe(15 * MIN);
      if (i > 0) expect(t.validFrom).toBe(tokens[i - 1]!.validTo);
    }
    expect(new Set(tokens.map((t) => t.token)).size).toBe(TOKENS_PER_REQUEST);
  });
  it('returns the same token for a slot already issued', async () => {
    const s = await register(h);
    const first = await tokensOf(h, s);
    h.clock.advance(20 * MIN);
    const second = await tokensOf(h, s);
    expect(second[0]).toEqual(first[1]);
    expect(second.slice(0, 95)).toEqual(first.slice(1));
  });
  it('ignores a body', async () => {
    const s = await register(h);
    expect((await call(h, 'POST', '/v1/tokens', { secret: s, body: { x: 1 } })).statusCode).toBe(
      200,
    );
  });
});

describe('PUT /v1/now-playing', () => {
  it('publishes a play; passthrough shares it at once', async () => {
    const s = await register(h);
    const res = await call(h, 'PUT', '/v1/now-playing', {
      secret: s,
      body: {
        title: ' Teardrop ',
        artist: 'Massive Attack',
        album: 'Mezzanine',
        durationMs: 330_000,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(NowPlayingResponse.parse(res.json())).toEqual({ status: 'shared' });
  });
  it('rejects empty, oversized and out-of-range fields', async () => {
    const s = await register(h);
    for (const body of [
      { title: '', artist: 'A' },
      { title: 'T' },
      { title: 'x'.repeat(201), artist: 'A' },
      { title: 'T', artist: 'A', durationMs: 5_000 },
      { title: 'T', artist: '\u0000\u0001' },
    ]) {
      await expectInvalid(await call(h, 'PUT', '/v1/now-playing', { secret: s, body }));
    }
  });
  it('refreshes the same track and replaces a different one', async () => {
    const s = await register(h);
    await play(h, s, 'One', 'A');
    h.clock.advance(MIN);
    await play(h, s, 'One', 'A');
    let rows = (await h.db.execute<{ n: number }>('select count(*)::int as n from plays')).rows;
    expect(rows[0]?.n).toBe(1);
    await play(h, s, 'Two', 'A');
    rows = (
      await h.db.execute<{ n: number }>(
        'select count(*)::int as n from plays where ended_at is null',
      )
    ).rows;
    expect(rows[0]?.n).toBe(1);
    const all = (await h.db.execute<{ n: number }>('select count(*)::int as n from plays')).rows;
    expect(all[0]?.n).toBe(2);
  });
  it('backdates the start by 10 seconds', async () => {
    const s = await register(h);
    await play(h, s);
    const r = await h.db.execute<{ started_at: string }>('select started_at from plays');
    expect(Date.parse(String(r.rows[0]?.started_at))).toBe(h.clock.now().getTime() - 10_000);
  });
});

describe('DELETE /v1/now-playing', () => {
  it('ends the open play', async () => {
    const s = await register(h);
    await play(h, s);
    expect((await call(h, 'DELETE', '/v1/now-playing', { secret: s })).statusCode).toBe(204);
    const r = await h.db.execute<{ n: number }>(
      'select count(*)::int as n from plays where ended_at is null',
    );
    expect(r.rows[0]?.n).toBe(0);
  });
  it('is fine with nothing playing', async () => {
    const s = await register(h);
    expect((await call(h, 'DELETE', '/v1/now-playing', { secret: s })).statusCode).toBe(204);
  });
});

describe('POST /v1/encounters/resolve', () => {
  it('resolves a sighting to a track and an encounter reference', async () => {
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a);
    const res = await call(h, 'POST', '/v1/encounters/resolve', {
      secret: b,
      body: { sightings: [sightingAt(aTokens, h.clock.now().getTime())] },
    });
    expect(res.statusCode).toBe(200);
    const { results } = ResolveResponse.parse(res.json());
    expect(results[0]).toMatchObject({
      status: 'ok',
      track: { title: 'Teardrop', artist: 'Massive Attack' },
    });
  });
  it('rejects empty, oversized and malformed batches', async () => {
    const s = await register(h);
    const good = { token: '0123456789abcdef0123', seenAt: '2026-12-09T12:00:00.000Z' };
    for (const body of [
      { sightings: [] },
      { sightings: Array(21).fill(good) },
      { sightings: [{ ...good, token: 'XYZ' }] },
      { sightings: [{ ...good, seenAt: 'yesterday' }] },
    ]) {
      await expectInvalid(await call(h, 'POST', '/v1/encounters/resolve', { secret: s, body }));
    }
  });
  it('answers in request order', async () => {
    const { b, aTokens } = await encounter(h);
    const results = await resolve(h, b, [
      { token: 'ffffffffffffffffffff', seenAt: h.clock.now().toISOString() },
      sightingAt(aTokens, h.clock.now().getTime()),
    ]);
    expect(results.map((r) => r.status)).toEqual(['expired', 'duplicate']);
  });
});

describe('POST /v1/reactions', () => {
  it('stores a reaction for the observed device', async () => {
    const { a, b, ref } = await encounter(h);
    const res = await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'fire' },
    });
    expect(res.statusCode).toBe(204);
    const inbox = InboxResponse.parse((await call(h, 'GET', '/v1/inbox', { secret: a })).json());
    expect(inbox.reactions).toHaveLength(1);
    expect(inbox.reactions[0]).toMatchObject({ kind: 'fire', track: { title: 'Teardrop' } });
  });
  it('rejects unknown kinds and forged, foreign or expired references', async () => {
    const { a, b, ref } = await encounter(h);
    await expectInvalid(
      await call(h, 'POST', '/v1/reactions', {
        secret: b,
        body: { encounterRef: ref, kind: 'kiss' },
      }),
    );
    await expectInvalid(
      await call(h, 'POST', '/v1/reactions', {
        secret: b,
        body: { encounterRef: 'AAAA' + ref.slice(4), kind: 'love' },
      }),
    );
    // A reference is bound to its observer.
    await expectInvalid(
      await call(h, 'POST', '/v1/reactions', {
        secret: a,
        body: { encounterRef: ref, kind: 'love' },
      }),
    );
    h.clock.advance(24 * 60 * MIN + 1_000);
    await expectInvalid(
      await call(h, 'POST', '/v1/reactions', {
        secret: b,
        body: { encounterRef: ref, kind: 'love' },
      }),
    );
  });
});

describe('GET /v1/inbox', () => {
  it('returns reactions after the cursor and today’s reach', async () => {
    const { a, b, ref } = await encounter(h);
    const empty = InboxResponse.parse((await call(h, 'GET', '/v1/inbox', { secret: a })).json());
    expect(empty).toEqual({ reactions: [], reachedToday: 1, cursor: null });
    await call(h, 'POST', '/v1/reactions', {
      secret: b,
      body: { encounterRef: ref, kind: 'wave' },
    });
    const first = InboxResponse.parse((await call(h, 'GET', '/v1/inbox', { secret: a })).json());
    expect(first.reactions).toHaveLength(1);
    const next = InboxResponse.parse(
      (await call(h, 'GET', '/v1/inbox', { secret: a, query: { cursor: first.cursor! } })).json(),
    );
    expect(next.reactions).toHaveLength(0);
    expect(next.cursor).toBe(first.cursor);
  });
  it('rejects a malformed cursor', async () => {
    const s = await register(h);
    await expectInvalid(await call(h, 'GET', '/v1/inbox', { secret: s, query: { cursor: 'abc' } }));
  });
});

describe('POST /v1/blocks', () => {
  it('blocks the person behind an encounter', async () => {
    const { b, ref } = await encounter(h);
    expect(
      (await call(h, 'POST', '/v1/blocks', { secret: b, body: { encounterRef: ref } })).statusCode,
    ).toBe(204);
    const r = await h.db.execute<{ n: number }>('select count(*)::int as n from blocks');
    expect(r.rows[0]?.n).toBe(1);
  });
  it('rejects a missing or forged reference', async () => {
    const s = await register(h);
    await expectInvalid(await call(h, 'POST', '/v1/blocks', { secret: s, body: {} }));
    await expectInvalid(
      await call(h, 'POST', '/v1/blocks', { secret: s, body: { encounterRef: 'abcdefgh' } }),
    );
  });
});

describe('POST /v1/reports', () => {
  it('stores a report with the track text and reason', async () => {
    const { b, ref } = await encounter(h);
    const res = await call(h, 'POST', '/v1/reports', {
      secret: b,
      body: { encounterRef: ref, reason: 'offensive' },
    });
    expect(res.statusCode).toBe(204);
    const r = await h.db.execute<{ track_title: string; reason: string }>(
      'select track_title, reason from reports',
    );
    expect(r.rows[0]).toEqual({ track_title: 'Teardrop', reason: 'offensive' });
  });
  it('rejects an unknown reason', async () => {
    const { b, ref } = await encounter(h);
    await expectInvalid(
      await call(h, 'POST', '/v1/reports', {
        secret: b,
        body: { encounterRef: ref, reason: 'spam' },
      }),
    );
  });
});
