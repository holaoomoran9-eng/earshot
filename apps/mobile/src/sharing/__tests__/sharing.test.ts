import { MAX_SIGHTINGS_PER_RESOLVE, REFILL_BELOW } from '@earshot/protocol';
import { Sharing } from '../sharing';
import {
  FakeApi,
  FakeClock,
  FakeNowPlaying,
  FakeRadio,
  MemoryStore,
  T0,
  sighting,
  strings,
  tok,
  tokensFrom,
} from '../testing/fakes';

const MIN = 60_000;
const track = { title: 'Earshot test track', artist: 'Diagnostics' };

function setup() {
  const clock = new FakeClock();
  const radio = new FakeRadio(clock);
  const api = new FakeApi(clock);
  const store = new MemoryStore();
  const player = new FakeNowPlaying();
  const resolved: string[] = [];
  const sharing = new Sharing({
    radio,
    api,
    nowPlaying: player,
    allowedSources: async () => ['com.spotify.music'],
    store,
    clock,
    strings,
    onResolved: (c) => {
      resolved.push(c.track.title);
    },
  });
  return { clock, radio, api, store, sharing, resolved, player };
}

describe('tick()', () => {
  it('runs its steps in order: publish, refill, resolve, inbox', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    await sharing.setTestTrack(track);
    api.calls = [];
    radio.queue.push(sighting(tok(1), T0));
    // Force every step to run on this tick.
    radio.tokens = [];
    const s = await sharing.state();
    s.np = { ...s.np, published: null };
    s.lastInboxPoll = null;
    const report = await sharing.tick();
    expect(report.steps).toEqual(['publish', 'refill', 'resolve', 'inbox']);
    expect(api.names()).toEqual(['putNowPlaying', 'issueTokens', 'resolve', 'inbox']);
  });

  it('refills tokens only below the threshold', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    radio.tokens = tokensFrom(T0, REFILL_BELOW).map((t) => ({
      token: t.token,
      validFrom: Date.parse(t.validFrom),
      validTo: Date.parse(t.validTo),
    }));
    api.calls = [];
    await sharing.tick();
    expect(api.names()).not.toContain('issueTokens');
    radio.tokens = radio.tokens.slice(1); // 47 left
    await sharing.tick();
    expect(api.names()).toContain('issueTokens');
    expect(radio.getState().slotsCovered).toBe(96);
  });

  it('measures the server-time offset, correcting for the round trip', async () => {
    const { sharing, radio, api } = setup();
    api.latencyMs = 200;
    api.serverSkewMs = 5_000;
    await sharing.start(1);
    expect(radio.offset).toBe(5_000);
  });

  it('resolves in batches of at most 20 and keeps request order', async () => {
    const { sharing, radio, api, resolved } = setup();
    await sharing.start(3);
    api.resolver = (s) => ({
      status: 'ok',
      encounterRef: 'ref',
      track: { title: s.token, artist: 'A' },
    });
    for (let i = 0; i < 45; i++) radio.queue.push(sighting(tok(i), T0));
    api.calls = [];
    await sharing.tick();
    const batches = api.calls
      .filter((c) => c.name === 'resolve')
      .map((c) => (c.arg as unknown[]).length);
    expect(batches).toEqual([MAX_SIGHTINGS_PER_RESOLVE, MAX_SIGHTINGS_PER_RESOLVE, 5]);
    expect(resolved[0]).toBe(tok(0));
    expect(resolved).toHaveLength(45);
    expect((await sharing.state()).pending).toHaveLength(0);
  });

  it('drops none, expired and duplicate; retries pending on the next three runs, then drops it', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    const status = {
      [tok(1)]: 'none',
      [tok(2)]: 'expired',
      [tok(3)]: 'duplicate',
      [tok(4)]: 'pending',
    } as const;
    api.resolver = (s) => ({ status: status[s.token as keyof typeof status] }) as never;
    [1, 2, 3, 4].forEach((n) => radio.queue.push(sighting(tok(n), T0)));
    const resolveCalls = () => api.calls.filter((c) => c.name === 'resolve');

    api.calls = [];
    await sharing.tick(); // first answer: pending
    expect((await sharing.state()).pending.map((p) => p.token)).toEqual([tok(4)]);
    for (let run = 1; run <= 3; run++) {
      await sharing.tick(); // retries 1, 2, 3
    }
    expect(resolveCalls()).toHaveLength(4);
    expect((await sharing.state()).pending).toHaveLength(0);
    await sharing.tick();
    expect(resolveCalls()).toHaveLength(4);
  });

  it('keeps sightings while offline and resolves them after reconnecting', async () => {
    const { sharing, radio, api, resolved, clock } = setup();
    await sharing.start(3);
    api.resolver = () => ({
      status: 'ok',
      encounterRef: 'ref',
      track: { title: 'Back', artist: 'A' },
    });
    api.offline = true;
    radio.queue.push(sighting(tok(1), T0));
    await sharing.tick();
    expect(radio.queue).toHaveLength(0); // drained from native
    expect((await sharing.state()).pending).toHaveLength(1); // but not lost
    expect((await sharing.state()).lastError).toMatch(/Network/);
    clock.advance(10 * MIN);
    api.offline = false;
    await sharing.tick();
    expect(resolved).toEqual(['Back']);
  });

  it('drops sightings older than the 2-hour resolve window without sending them', async () => {
    const { sharing, radio, api, clock } = setup();
    await sharing.start(null);
    api.offline = true;
    radio.queue.push(sighting(tok(1), clock.now()));
    await sharing.tick();
    clock.advance(2 * 60 * MIN + 1);
    api.offline = false;
    api.calls = [];
    await sharing.tick();
    expect(api.names()).not.toContain('resolve');
    expect((await sharing.state()).pending).toHaveLength(0);
  });

  it('spends at most 8 seconds on network calls', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    for (let i = 0; i < 200; i++) radio.queue.push(sighting(tok(i), T0));
    api.latencyMs = 3_000;
    api.calls = [];
    await sharing.tick();
    const total = api.calls.length * 3_000;
    expect(total).toBeLessThanOrEqual(9_000);
    expect(api.calls.every((c) => (c.timeoutMs ?? 0) <= 8_000)).toBe(true);
    // Whatever was not sent stays queued.
    expect((await sharing.state()).pending.length).toBeGreaterThan(0);
  });

  it('polls the inbox at most every 5 minutes', async () => {
    const { sharing, api, clock } = setup();
    await sharing.start(3);
    api.calls = [];
    await sharing.tick();
    clock.advance(4 * MIN);
    await sharing.tick();
    expect(api.names()).not.toContain('inbox');
    clock.advance(MIN);
    await sharing.tick();
    expect(api.names()).toContain('inbox');
  });

  it('shares one run between concurrent calls', async () => {
    const { sharing, api } = setup();
    await sharing.start(3);
    api.calls = [];
    (await sharing.state()).lastInboxPoll = null;
    await Promise.all([sharing.tick(), sharing.tick(), sharing.tick()]);
    expect(api.names().filter((n) => n === 'inbox')).toHaveLength(1);
  });

  it('publishes the test track at once, advertises when shared, stops when refused', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    await sharing.setTestTrack(track);
    expect(radio.advertising).toBe(true);
    api.nowPlaying = { status: 'not_shared', reason: 'not_in_catalogue' };
    await sharing.setTestTrack({ title: 'Other', artist: 'X' });
    expect(radio.advertising).toBe(false);
    expect((await sharing.state()).np.notShared?.reason).toBe('not_in_catalogue');
    await sharing.setTestTrack(null);
    expect(radio.advertising).toBe(false);
  });

  it('refreshes a published play every 10 minutes', async () => {
    const { sharing, api, clock } = setup();
    await sharing.start(3);
    await sharing.setTestTrack(track);
    api.calls = [];
    clock.advance(9 * MIN);
    await sharing.tick();
    expect(api.names()).not.toContain('putNowPlaying');
    clock.advance(MIN);
    await sharing.tick();
    expect(api.names()).toContain('putNowPlaying');
  });
});

describe('session end', () => {
  it('stops at sharingUntil: radio off and the play ended', async () => {
    const { sharing, radio, api, clock } = setup();
    await sharing.start(1);
    await sharing.setTestTrack(track);
    clock.advance(60 * MIN);
    api.calls = [];
    const report = await sharing.tick();
    expect(report.steps).toEqual(['cutoff']);
    expect(radio.calls.at(-1)).toBe('stopSharing');
    expect(api.names()).toEqual(['deleteNowPlaying']);
    expect((await sharing.state()).active).toBe(false);
  });

  it('follows a stop made natively (Android notification)', async () => {
    const { sharing, radio } = setup();
    await sharing.start(3);
    radio.sharing = false;
    await sharing.tick();
    expect((await sharing.state()).active).toBe(false);
  });
});

describe('rule 1 of SPEC §10: off means off', () => {
  it('with sharing off, tick() touches neither the radio nor the backend', async () => {
    const { sharing, radio, api, player } = setup();
    player.play('Song', 'Band', { positionMs: 60_000 });
    radio.queue.push(sighting(tok(1), T0));
    for (let i = 0; i < 3; i++) await sharing.tick();
    expect(radio.calls).toEqual([]);
    expect(api.calls).toEqual([]);
    expect(player.calls).toEqual([]);
  });

  it('after stop(), nothing advertises, scans or calls the backend', async () => {
    const { sharing, radio, api, clock } = setup();
    await sharing.start(3);
    await sharing.setTestTrack(track);
    await sharing.stop();
    expect(radio.getState().advertising).toBe(false);
    expect(radio.getState().scanning).toBe(false);
    radio.calls = [];
    api.calls = [];
    radio.queue.push(sighting(tok(1), T0));
    clock.advance(30 * MIN);
    for (let i = 0; i < 3; i++) await sharing.tick();
    expect(radio.calls).toEqual([]);
    expect(api.calls).toEqual([]);
  });
});

describe('reset()', () => {
  it('stops the radio and forgets the session without calling the backend', async () => {
    const { sharing, radio, api } = setup();
    await sharing.start(3);
    await sharing.setTestTrack(track);
    api.calls = [];
    await sharing.reset();
    expect(radio.getState().sharing).toBe(false);
    expect(api.calls).toEqual([]);
    expect((await sharing.state()).active).toBe(false);
    expect((await sharing.state()).testTrack).toBeNull();
  });
});

describe('pause (SPEC §3 item 8)', () => {
  it('while paused, nothing calls the backend; the timer still ends the session; resume carries on', async () => {
    const { sharing, radio, api, clock, player } = setup();
    player.play('Song', 'Band', { positionMs: 20_000 });
    await sharing.start(1);
    await sharing.pause();
    expect(radio.getState().scanning).toBe(false);
    api.calls = [];
    radio.queue.push(sighting(tok(1), clock.now()));
    clock.advance(10 * MIN);
    await sharing.tick();
    expect(api.calls).toEqual([]);
    await sharing.resume();
    expect(radio.paused).toBe(false);
    expect(api.names()).toContain('resolve');
    await sharing.pause();
    clock.advance(60 * MIN);
    await sharing.tick();
    expect((await sharing.state()).active).toBe(false);
  });
});
