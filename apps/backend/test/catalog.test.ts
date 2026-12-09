import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { catalogTracks, devices, plays } from '../src/db/schema.ts';
import { FakeScheduler } from '../src/scheduler.ts';
import { MusicBrainzClient } from '../src/services/musicbrainz.ts';
import { CATALOG_LIMITS, MusicBrainzCatalog } from '../src/services/musicbrainzCatalog.ts';
import type { Catalog } from '../src/services/catalog.ts';
import { putPlay } from '../src/services/plays.ts';
import { FakeMusicBrainz, coverFound, json, unavailable } from './fakeMusicBrainz.ts';
import {
  DAY,
  HOUR,
  type Harness,
  TEST_MB_USER_AGENT,
  call,
  play,
  register,
  resolve,
  sightingAt,
  tokensOf,
  useHarness,
} from './helpers.ts';

interface Ctx {
  mb: FakeMusicBrainz;
  scheduler: FakeScheduler;
  catalog: MusicBrainzCatalog;
}
const ctx = {} as Ctx;

function makeCatalog(h: Harness, capacity?: number) {
  const mb = new FakeMusicBrainz(h.clock);
  const scheduler = new FakeScheduler(h.clock);
  const catalog = new MusicBrainzCatalog(
    h.db,
    new MusicBrainzClient(TEST_MB_USER_AGENT, mb.fetch),
    h.clock,
    scheduler,
    capacity !== undefined ? { queueCapacity: capacity } : {},
  );
  return { mb, scheduler, catalog };
}

const h = useHarness({
  catalog: (harness) => {
    Object.assign(ctx, makeCatalog(harness));
    return ctx.catalog;
  },
});

const TEARDROP_RELEASE = '6b2f4d58-7e0a-4c1b-9d3e-2f4a6b8c0d41';
const TEARDROP_ART = `https://coverartarchive.org/release/${TEARDROP_RELEASE}/front-250`;

/** Massive Attack searches find Teardrop; everything else finds nothing. */
function teardropCatalogue() {
  ctx.mb.search = (q) =>
    q.toLowerCase().includes('artist:"massive attack"')
      ? json('match-teardrop')
      : json('no-results');
  ctx.mb.cover = coverFound;
}

async function putNowPlaying(secret: string, title: string, artist: string, album?: string) {
  const res = await call(h, 'PUT', '/v1/now-playing', {
    secret,
    body: { title, artist, ...(album ? { album } : {}) },
  });
  expect(res.statusCode).toBe(200);
  return res.json<{ status: string; reason?: string }>();
}

async function deviceIds(): Promise<string[]> {
  return (await h.db.select({ id: devices.id }).from(devices)).map((d) => d.id);
}

/** Every pair of consecutive requests is at least one second apart. */
function expectPaced(times: number[]) {
  const sorted = [...times].sort((x, y) => x - y);
  for (let i = 1; i < sorted.length; i++) {
    expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(CATALOG_LIMITS.requestIntervalMs);
  }
}

describe('pending flow (SPEC §7 rules 2, 3, 5, 6)', () => {
  it('a miss is pending, the worker matches it, and resolve then returns catalogue text and art', async () => {
    teardropCatalogue();
    const a = await register(h);
    const b = await register(h, 'ios');
    const aTokens = await tokensOf(h, a);
    const sighting = sightingAt(aTokens, h.clock.now().getTime());

    expect(await putNowPlaying(a, 'Teardrop - Remastered 2011', 'Massive Attack')).toEqual({
      status: 'pending',
    });
    expect(await resolve(h, b, [sighting])).toEqual([{ status: 'pending' }]);
    expect(ctx.mb.calls).toHaveLength(0); // nothing leaves before the worker's turn

    await ctx.scheduler.runAll();
    expect(ctx.mb.calls.map((c) => c.method)).toEqual(['GET', 'HEAD']);
    expectPaced(ctx.mb.calls.map((c) => c.at));

    const [row] = await h.db.select().from(catalogTracks);
    expect(row).toMatchObject({
      normKey: 'massive attack\tteardrop',
      status: 'matched',
      title: 'Teardrop',
      artist: 'Massive Attack',
      album: 'Mezzanine',
      recordingId: '8f4a5a76-2f4c-4f4e-9c3e-5b7b0a3d1c01',
      releaseId: TEARDROP_RELEASE,
      artworkUrl: TEARDROP_ART,
      recheckAt: null,
    });
    const [p] = await h.db.select().from(plays);
    expect(p).toMatchObject({ matchStatus: 'matched', catalogTrackId: row!.id });

    expect(await putNowPlaying(a, 'Teardrop - Remastered 2011', 'Massive Attack')).toEqual({
      status: 'shared',
    });
    const [r] = await resolve(h, b, [sighting]);
    expect(r).toMatchObject({
      status: 'ok',
      track: {
        title: 'Teardrop',
        artist: 'Massive Attack',
        album: 'Mezzanine',
        artworkUrl: TEARDROP_ART,
      },
    });
  });

  it('a matched key is shared at once, with no request', async () => {
    teardropCatalogue();
    const a = await register(h);
    const c = await register(h);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    await ctx.scheduler.runAll();
    const before = ctx.mb.calls.length;
    expect(await putNowPlaying(c, 'TEARDROP (Live)', 'massive attack')).toEqual({
      status: 'shared',
    });
    expect(ctx.mb.calls).toHaveLength(before);
    expect(ctx.scheduler.pending).toBe(0);
  });

  it('one queue entry per norm_key: three devices, one search', async () => {
    teardropCatalogue();
    const secrets = [await register(h), await register(h), await register(h)];
    for (const s of secrets) {
      expect((await putNowPlaying(s, 'Teardrop', 'Massive Attack')).status).toBe('pending');
    }
    await putNowPlaying(secrets[0]!, 'Teardrop', 'Massive Attack'); // a refresh while pending
    expect(ctx.catalog.queued).toBe(1);
    await ctx.scheduler.runAll();
    expect(ctx.mb.searches).toHaveLength(1);
    const rows = await h.db.select({ s: plays.matchStatus }).from(plays);
    expect(rows.map((r) => r.s)).toEqual(['matched', 'matched', 'matched']);
  });

  it('a missing cover stores a null artwork URL and resolve omits artworkUrl', async () => {
    teardropCatalogue();
    ctx.mb.cover = () => new Response(null, { status: 404 });
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    await ctx.scheduler.runAll();
    const [row] = await h.db.select().from(catalogTracks);
    expect(row).toMatchObject({ status: 'matched', artworkUrl: null });
    const [r] = await resolve(h, b, [sightingAt(aTokens, h.clock.now().getTime())]);
    expect(r).toMatchObject({ status: 'ok' });
    expect(r!.track).toEqual({ title: 'Teardrop', artist: 'Massive Attack', album: 'Mezzanine' });
  });
});

describe('not in the catalogue (SPEC §7 rule 2, §8 recheck)', () => {
  it('an unmatched key gives none, not_shared, and is rechecked after 30 days', async () => {
    teardropCatalogue();
    const a = await register(h);
    const b = await register(h);
    const aTokens = await tokensOf(h, a);
    const sighting = sightingAt(aTokens, h.clock.now().getTime());
    expect(await putNowPlaying(a, 'Demo 3', 'My Garage Band')).toEqual({ status: 'pending' });
    await ctx.scheduler.runAll();
    expect(ctx.mb.calls).toHaveLength(1);

    const [row] = await h.db.select().from(catalogTracks);
    expect(row).toMatchObject({ status: 'unmatched', title: null });
    expect(row!.recheckAt!.getTime() - row!.checkedAt.getTime()).toBe(30 * DAY);
    expect(await resolve(h, b, [sighting])).toEqual([{ status: 'none' }]);
    expect(await putNowPlaying(a, 'Demo 3', 'My Garage Band')).toEqual({
      status: 'not_shared',
      reason: 'not_in_catalogue',
    });

    // Another device, 29 days later: still a known miss, no request.
    h.clock.advance(29 * DAY);
    const c = await register(h);
    expect(await putNowPlaying(c, 'Demo 3', 'My Garage Band')).toEqual({
      status: 'not_shared',
      reason: 'not_in_catalogue',
    });
    expect(ctx.mb.calls).toHaveLength(1);

    // After 30 days the key is looked up again.
    h.clock.advance(1 * DAY);
    expect(await putNowPlaying(c, 'Demo 3', 'My Garage Band')).toEqual({ status: 'pending' });
    await ctx.scheduler.runAll();
    expect(ctx.mb.calls).toHaveLength(2);
  });
});

describe('503 back-off (SPEC §7 rule 7)', () => {
  it('backs off after each 503 and marks the key unmatched for 24 hours after 3 attempts', async () => {
    ctx.mb.search = () => unavailable();
    const a = await register(h);
    expect(await putNowPlaying(a, 'Teardrop', 'Massive Attack')).toEqual({ status: 'pending' });
    await ctx.scheduler.runAll();

    const times = ctx.mb.calls.map((c) => c.at);
    expect(times).toHaveLength(3);
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(CATALOG_LIMITS.backoffBaseMs);
    expect(times[2]! - times[1]!).toBeGreaterThanOrEqual(2 * CATALOG_LIMITS.backoffBaseMs);

    const [row] = await h.db.select().from(catalogTracks);
    expect(row).toMatchObject({ status: 'unmatched' });
    expect(row!.recheckAt!.getTime() - row!.checkedAt.getTime()).toBe(24 * HOUR);
    expect((await h.db.select().from(plays))[0]!.matchStatus).toBe('unmatched');
    expect(await putNowPlaying(a, 'Teardrop', 'Massive Attack')).toEqual({
      status: 'not_shared',
      reason: 'not_in_catalogue',
    });

    // 24 hours later MusicBrainz is back; the next publish looks it up again.
    h.clock.advance(24 * HOUR);
    teardropCatalogue();
    const b = await register(h);
    expect(await putNowPlaying(b, 'Teardrop', 'Massive Attack')).toEqual({ status: 'pending' });
    await ctx.scheduler.runAll();
    const [after] = await h.db.select().from(catalogTracks);
    expect(after).toMatchObject({ status: 'matched', recheckAt: null, artworkUrl: TEARDROP_ART });
  });

  it('honours Retry-After, then matches on the next attempt', async () => {
    let n = 0;
    ctx.mb.search = () => (n++ === 0 ? unavailable(30) : json('match-teardrop'));
    ctx.mb.cover = coverFound;
    const a = await register(h);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    await ctx.scheduler.runAll();
    const [first, second] = ctx.mb.calls.map((c) => c.at);
    expect(second! - first!).toBeGreaterThanOrEqual(30_000);
    expect((await h.db.select().from(plays))[0]!.matchStatus).toBe('matched');
  });

  it('a cover that stays unavailable keeps the match, without artwork', async () => {
    teardropCatalogue();
    ctx.mb.cover = () => unavailable();
    const a = await register(h);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    await ctx.scheduler.runAll();
    expect(ctx.mb.calls.map((c) => c.method)).toEqual(['GET', 'HEAD', 'HEAD', 'HEAD']);
    const [row] = await h.db.select().from(catalogTracks);
    expect(row).toMatchObject({ status: 'matched', artworkUrl: null });
  });
});

describe('rate (SPEC §7 rule 4)', () => {
  it('never sends more than one request per second, cover-art HEADs and 503s included', async () => {
    // Half the tracks match (search + HEAD), half miss (search only); every 7th request is a 503.
    let n = 0;
    ctx.mb.search = (q) => {
      if (++n % 7 === 0) return unavailable();
      return q.toLowerCase().includes('artist:"massive attack"')
        ? json('match-teardrop')
        : json('no-results');
    };
    ctx.mb.cover = () => (++n % 7 === 0 ? unavailable() : coverFound());

    // 30 devices publish 30 different tracks, 300 ms apart, while the worker is running.
    for (let i = 0; i < 30; i++) {
      const s = await register(h);
      const artist = i % 2 === 0 ? 'Massive Attack' : `Band ${i}`;
      expect((await putNowPlaying(s, `Song ${i}`, artist)).status).toBe('pending');
      await ctx.scheduler.advance(300);
    }
    await ctx.scheduler.runAll();

    const times = ctx.mb.calls.map((c) => c.at);
    expect(times.length).toBeGreaterThanOrEqual(45); // 30 searches + 15 HEADs + retries
    expectPaced(times);
    // Equivalently: no one-second window holds two requests.
    for (const t of times) {
      expect(times.filter((u) => u >= t && u < t + 1000)).toHaveLength(1);
    }
    expect(ctx.catalog.queued).toBe(0);
    const statuses = await h.db.select({ s: plays.matchStatus }).from(plays);
    expect(statuses.filter((r) => r.s === 'pending')).toHaveLength(0);
  });

  it('a request after an idle spell still waits for the second to pass', async () => {
    teardropCatalogue();
    const a = await register(h);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    await ctx.scheduler.advance(0); // the search leaves at once
    await ctx.scheduler.advance(400);
    const b = await register(h);
    await putNowPlaying(b, 'Something Else', 'Another Band');
    await ctx.scheduler.runAll();
    expectPaced(ctx.mb.calls.map((c) => c.at));
    expect(ctx.mb.calls).toHaveLength(3);
  });
});

describe('queue capacity (SPEC §7 rule 3)', () => {
  it('a full queue answers not_shared / catalogue_busy, and the play recovers on refresh', async () => {
    ctx.catalog.stop();
    const small = makeCatalog(h, 2);
    small.mb.search = () => json('no-results');
    for (let i = 0; i < 3; i++) await register(h);
    const [d1, d2, d3] = await deviceIds();
    const now = () => h.clock.now();
    const put = (d: string, title: string) =>
      putPlay(h.db, small.catalog, d, { title, artist: 'Band' }, now());

    expect(await put(d1!, 'One')).toEqual({ status: 'pending' });
    expect(await put(d2!, 'Two')).toEqual({ status: 'pending' });
    expect(await put(d3!, 'Three')).toEqual({ status: 'not_shared', reason: 'catalogue_busy' });
    const [busy] = await h.db.select().from(plays).where(eq(plays.deviceId, d3!));
    expect(busy).toMatchObject({ matchStatus: 'unmatched', catalogTrackId: null });

    await small.scheduler.runAll();
    expect(small.catalog.queued).toBe(0);
    expect(await put(d3!, 'Three')).toEqual({ status: 'pending' }); // the refresh queues it now
    await small.scheduler.runAll();
    expect(await put(d3!, 'Three')).toEqual({ status: 'not_shared', reason: 'not_in_catalogue' });
  });

  it('the default capacity is 10,000', () => {
    expect(CATALOG_LIMITS.queueCapacity).toBe(10_000);
  });
});

describe('restart', () => {
  it('plays left pending by a restart are queued again on start', async () => {
    const a = await register(h);
    await putNowPlaying(a, 'Teardrop', 'Massive Attack');
    ctx.catalog.stop(); // the process dies with its in-memory queue
    const fresh = makeCatalog(h);
    fresh.mb.search = () => json('match-teardrop');
    await fresh.catalog.start();
    expect(fresh.catalog.queued).toBe(1);
    await fresh.scheduler.runAll();
    expect((await h.db.select().from(plays))[0]!.matchStatus).toBe('matched');
  });
});

describe('only catalogue text in musicbrainz mode (SPEC §7)', () => {
  // Raw client text that the catalogue never contains.
  const RAW = {
    title: 'teardrop (LIVE rawmark-title)',
    artist: 'MASSIVE ATTACK',
    album: 'rawmark-album',
  };

  function expectNoRawText(value: unknown) {
    const text = JSON.stringify(value);
    expect(text).not.toMatch(/rawmark/i);
    expect(text).not.toContain(RAW.title);
    expect(text).not.toContain(RAW.artist);
    expect(text).not.toContain(RAW.album);
  }

  it('resolve never contains raw client text, whatever the play status; reactions and inbox neither', async () => {
    teardropCatalogue();
    const a = await register(h); // plays the matched track
    const m = await register(h); // plays a track not in the catalogue
    const p = await register(h); // plays a track still pending
    const o = await register(h); // observer
    const [aTokens, mTokens, pTokens] = [
      await tokensOf(h, a),
      await tokensOf(h, m),
      await tokensOf(h, p),
    ];
    const t = h.clock.now().getTime();

    await putNowPlaying(a, RAW.title, RAW.artist, RAW.album);
    await putNowPlaying(m, 'rawmark miss', 'rawmark band', RAW.album);
    await ctx.scheduler.runAll();
    await putNowPlaying(p, 'rawmark pending', 'Massive Attack', RAW.album);

    const results = await resolve(h, o, [
      sightingAt(aTokens, t),
      sightingAt(mTokens, t),
      sightingAt(pTokens, t),
    ]);
    expect(results.map((r) => r.status)).toEqual(['ok', 'none', 'pending']);
    expect(results[0]!.track).toEqual({
      title: 'Teardrop',
      artist: 'Massive Attack',
      album: 'Mezzanine',
      artworkUrl: TEARDROP_ART,
    });
    expectNoRawText(results);

    // The reaction stores, and the inbox returns, the catalogue text carried by the reference.
    const ref = results[0]!.encounterRef as string;
    const react = await call(h, 'POST', '/v1/reactions', {
      secret: o,
      body: { encounterRef: ref, kind: 'love' },
    });
    expect(react.statusCode).toBe(204);
    const inbox = await call(h, 'GET', '/v1/inbox', { secret: a });
    const body = inbox.json<{ reactions: { track: unknown }[] }>();
    expect(body.reactions[0]!.track).toEqual({ title: 'Teardrop', artist: 'Massive Attack' });
    expectNoRawText(body);
  });

  it('a play published in passthrough mode before a switch to musicbrainz resolves to none', async () => {
    const a = await register(h);
    const o = await register(h);
    const aTokens = await tokensOf(h, a);
    await play(h, a, RAW.title, RAW.artist);
    await h.db.update(plays).set({ matchStatus: 'passthrough', catalogTrackId: null });
    const results = await resolve(h, o, [sightingAt(aTokens, h.clock.now().getTime())]);
    expect(results).toEqual([{ status: 'none' }]);
    expectNoRawText(results);
  });
});

describe('a lookup that ends while the play is being written', () => {
  it('a play written as pending after its key settled is settled at once', async () => {
    const [row] = await h.db
      .insert(catalogTracks)
      .values({
        normKey: 'band\tsong',
        status: 'matched',
        title: 'Song',
        artist: 'Band',
        checkedAt: h.clock.now(),
      })
      .returning({ id: catalogTracks.id });
    let calls = 0;
    // First answer is stale (the key was still queued); the worker settles it just after.
    const racing: Catalog = {
      mode: 'musicbrainz',
      classify: async () =>
        calls++ === 0
          ? { matchStatus: 'pending', catalogTrackId: null }
          : { matchStatus: 'matched', catalogTrackId: row!.id },
    };
    await register(h);
    const [d] = await deviceIds();
    const res = await putPlay(h.db, racing, d!, { title: 'Song', artist: 'Band' }, h.clock.now());
    expect(res).toEqual({ status: 'shared' });
    expect((await h.db.select().from(plays))[0]).toMatchObject({
      matchStatus: 'matched',
      catalogTrackId: row!.id,
    });
  });
});
