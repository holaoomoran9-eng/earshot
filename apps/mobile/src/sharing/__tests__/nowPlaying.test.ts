import {
  PAUSE_GRACE_MS,
  PLAY_REFRESH_MS,
  PUBLISH_AFTER_MS,
  PUBLISH_RETRY_STEADY_MS,
} from '@earshot/protocol';
import { IDLE, nextDueAt, phase, shareable, step } from '../nowPlaying';
import { MusicAccessError, Sharing } from '../sharing';
import {
  FakeApi,
  FakeClock,
  FakeNowPlaying,
  FakeRadio,
  MemoryStore,
  strings,
} from '../testing/fakes';

const SEC = 1_000;
const MIN = 60 * SEC;

async function setup(allowed: string[] | null = ['com.spotify.music', 'deezer.android.app']) {
  const clock = new FakeClock();
  const radio = new FakeRadio(clock);
  const api = new FakeApi(clock);
  const player = new FakeNowPlaying();
  const sharing = new Sharing({
    radio,
    api,
    nowPlaying: player,
    allowedSources: async () => allowed,
    store: new MemoryStore(),
    clock,
    strings,
  });
  await sharing.start(8);
  api.calls = [];
  radio.calls = [];
  /** Advances the clock and runs a tick. */
  const at = async (ms: number) => {
    clock.advance(ms);
    return sharing.tick();
  };
  const puts = () => api.calls.filter((c) => c.name === 'putNowPlaying').map((c) => c.arg);
  const deletes = () => api.names().filter((n) => n === 'deleteNowPlaying').length;
  const np = async () => (await sharing.state()).np;
  return { clock, radio, api, player, sharing, at, puts, deletes, np };
}

describe('the 10-second publish delay', () => {
  it('publishes only after 10 s of continuous play, then advertises', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band');
    await t.at(0);
    expect(phase(await t.np())).toBe('candidate');
    expect(t.puts()).toEqual([]);
    expect(t.radio.advertising).toBe(false);
    await t.at(PUBLISH_AFTER_MS - 1);
    expect(t.puts()).toEqual([]);
    await t.at(1);
    expect(t.puts()).toEqual([{ title: 'Song A', artist: 'Band', durationMs: 200_000 }]);
    expect(phase(await t.np())).toBe('published');
    expect(t.radio.advertising).toBe(true);
    expect(t.radio.calls).toContain('setAdvertising:true');
  });

  it('restarts the delay when the track pauses before 10 s', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band');
    await t.at(0);
    await t.at(6 * SEC);
    t.player.pause();
    await t.at(SEC);
    expect(phase(await t.np())).toBe('idle');
    t.player.play('Song A', 'Band', { positionMs: 7 * SEC });
    await t.at(SEC);
    await t.at(6 * SEC);
    expect(t.puts()).toEqual([]);
    await t.at(4 * SEC);
    expect(t.puts()).toHaveLength(1);
  });

  it('on a wake, a playback position of 10 s or more counts at once', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 95 * SEC });
    await t.at(0);
    expect(t.puts()).toHaveLength(1);
    expect(t.radio.advertising).toBe(true);
  });

  it('asks for an early tick at the end of the delay', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band');
    const report = await t.at(0);
    expect(report.nextDueAt).toBe(t.clock.now() + PUBLISH_AFTER_MS);
  });
});

describe('the 60-second pause grace', () => {
  async function published() {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.api.calls = [];
    return t;
  }

  it('keeps advertising for 60 s after a pause, then deletes the play and stops', async () => {
    const t = await published();
    t.player.pause();
    await t.at(SEC);
    expect(phase(await t.np())).toBe('paused');
    expect(t.radio.advertising).toBe(true);
    await t.at(PAUSE_GRACE_MS - 1);
    expect(t.deletes()).toBe(0);
    expect(t.radio.advertising).toBe(true);
    await t.at(1);
    expect(t.deletes()).toBe(1);
    expect(t.radio.advertising).toBe(false);
    expect(phase(await t.np())).toBe('idle');
  });

  it('a player that stops (no track at all) is a pause too', async () => {
    const t = await published();
    t.player.current = null;
    await t.at(SEC);
    expect(phase(await t.np())).toBe('paused');
    await t.at(PAUSE_GRACE_MS);
    expect(t.deletes()).toBe(1);
  });

  it('returns to Published without an API call when the same track resumes in time', async () => {
    const t = await published();
    t.player.pause();
    await t.at(SEC);
    t.player.play('Song A', 'Band', { positionMs: 21 * SEC });
    await t.at(50 * SEC);
    expect(phase(await t.np())).toBe('published');
    expect(t.api.calls).toEqual([]);
    await t.at(2 * MIN);
    expect(t.deletes()).toBe(0);
    expect(t.radio.advertising).toBe(true);
  });
});

describe('a track change', () => {
  it('moves to Candidate for the new track; the old play stays live until the new one is published', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.api.calls = [];
    t.player.play('Song B', 'Band');
    await t.at(SEC);
    expect(phase(await t.np())).toBe('candidate');
    expect((await t.np()).published?.track.title).toBe('Song A');
    expect(t.radio.advertising).toBe(true);
    await t.at(PUBLISH_AFTER_MS);
    // One PUT for the new track; the backend ends the old play. No DELETE.
    expect(t.puts()).toEqual([{ title: 'Song B', artist: 'Band', durationMs: 200_000 }]);
    expect(t.deletes()).toBe(0);
    expect((await t.np()).published?.track.title).toBe('Song B');
    expect(t.radio.advertising).toBe(true);
  });

  it('ends the old play when the grace timer ends before the new track is published', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.api.calls = [];
    t.player.play('Song B', 'Band');
    t.api.offline = true; // Song B cannot be published
    await t.at(SEC);
    for (let i = 0; i < 4; i++) await t.at(20 * SEC);
    expect((await t.np()).published).toBeNull();
    expect(t.deletes()).toBe(1);
    expect(t.radio.advertising).toBe(false);
  });

  it('does not send a refused track again while it keeps playing', async () => {
    const t = await setup();
    t.api.nowPlaying = { status: 'not_shared', reason: 'not_in_catalogue' };
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    await t.at(MIN);
    await t.at(PLAY_REFRESH_MS);
    expect(t.puts()).toHaveLength(1);
    expect((await t.np()).notShared?.reason).toBe('not_in_catalogue');
    expect(t.radio.advertising).toBe(false);
    // A different track clears the refusal.
    t.api.nowPlaying = { status: 'shared' };
    t.player.play('Song B', 'Band', { positionMs: 20 * SEC });
    await t.at(SEC);
    expect((await t.np()).notShared).toBeNull();
    expect(t.radio.advertising).toBe(true);
  });
});

describe('the 10-minute refresh', () => {
  it('re-sends PUT every 10 minutes while the track is published', async () => {
    const t = await setup();
    t.player.play('Long mix', 'DJ', { positionMs: 20 * SEC, durationMs: 19 * MIN });
    await t.at(0);
    expect(t.puts()).toHaveLength(1);
    await t.at(PLAY_REFRESH_MS - SEC);
    expect(t.puts()).toHaveLength(1);
    await t.at(SEC);
    expect(t.puts()).toHaveLength(2);
    await t.at(PLAY_REFRESH_MS);
    expect(t.puts()).toHaveLength(3);
  });

  it('refreshes at the next wake after 10 minutes (iPhone)', async () => {
    const t = await setup();
    t.player.play('Long mix', 'DJ', { positionMs: 20 * SEC, durationMs: 19 * MIN });
    await t.at(0);
    await t.at(17 * MIN);
    expect(t.puts()).toHaveLength(2);
  });

  it('re-sends a pending play every 30 s until the catalogue settles', async () => {
    const t = await setup();
    t.api.nowPlaying = { status: 'pending' };
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    expect(t.radio.advertising).toBe(true);
    await t.at(PUBLISH_RETRY_STEADY_MS);
    expect(t.puts()).toHaveLength(2);
    t.api.nowPlaying = { status: 'shared' };
    await t.at(PUBLISH_RETRY_STEADY_MS);
    expect(t.puts()).toHaveLength(3);
    await t.at(PUBLISH_RETRY_STEADY_MS);
    expect(t.puts()).toHaveLength(3);
  });
});

describe('filters: duration, advertisement, allowlist', () => {
  const reading = {
    title: ' Song ',
    artist: ' Band ',
    album: '',
    durationMs: 200_000,
    positionMs: 0,
    isPlaying: true,
    isAdvertisement: false,
    source: 'com.spotify.music',
  };
  const allowed = ['com.spotify.music'];

  it('cleans text and drops an empty album', () => {
    expect(shareable(reading, allowed)).toEqual({
      title: 'Song',
      artist: 'Band',
      durationMs: 200_000,
    });
  });

  it.each([
    ['under 30 s', 29_999, false],
    ['exactly 30 s', 30_000, true],
    ['exactly 20 min', 1_200_000, true],
    ['over 20 min', 1_200_001, false],
    ['unknown (null)', null, true],
    ['unknown (0)', 0, true],
    ['unknown (-1)', -1, true],
  ])('duration %s → shareable: %s', (_l, durationMs, ok) => {
    expect(shareable({ ...reading, durationMs }, allowed) !== null).toBe(ok);
  });

  it('omits an unknown duration from the request', () => {
    expect(shareable({ ...reading, durationMs: -1 }, allowed)).not.toHaveProperty('durationMs');
  });

  it('drops an item marked as an advertisement', () => {
    expect(shareable({ ...reading, isAdvertisement: true }, allowed)).toBeNull();
  });

  it('needs both title and artist after trimming', () => {
    expect(shareable({ ...reading, title: '  ' }, allowed)).toBeNull();
    expect(shareable({ ...reading, artist: null }, allowed)).toBeNull();
  });

  it('reads only allowlisted players the user left on; no filter on iPhone', () => {
    expect(shareable({ ...reading, source: 'com.android.chrome' }, allowed)).toBeNull();
    expect(shareable({ ...reading, source: null }, allowed)).toBeNull();
    expect(shareable({ ...reading, source: null }, null)).not.toBeNull();
  });

  it('a track from a switched-off app is never published', async () => {
    const t = await setup(['deezer.android.app']);
    t.player.play('Song A', 'Band', { positionMs: 60 * SEC, source: 'com.spotify.music' });
    await t.at(0);
    await t.at(MIN);
    expect(t.puts()).toEqual([]);
    expect(t.radio.advertising).toBe(false);
  });

  it('an ad that interrupts a published track counts as a pause', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.player.play('Advert', 'Brand', { isAdvertisement: true, durationMs: 30_000 });
    await t.at(SEC);
    expect(phase(await t.np())).toBe('paused');
    expect(t.puts()).toHaveLength(1);
  });
});

describe('retry backoff', () => {
  it('retries a failed PUT after 2, 4 and 8 s, then every 30 s, while the track plays', async () => {
    const t = await setup();
    t.api.offline = true;
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    const due: number[] = [];
    const start = t.clock.now();
    // Tick every second for 2 minutes; record when a PUT is attempted.
    for (let i = 0; i < 120; i++) {
      const before = t.puts().length;
      await t.at(SEC);
      if (t.puts().length > before) due.push((t.clock.now() - start) / SEC);
    }
    expect(due.slice(0, 6)).toEqual([2, 6, 14, 44, 74, 104]);
    expect(t.radio.advertising).toBe(false);
  });

  it('stops retrying once the track is no longer playing', async () => {
    const t = await setup();
    t.api.offline = true;
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.player.pause();
    const before = t.puts().length;
    for (let i = 0; i < 60; i++) await t.at(SEC);
    expect(t.puts().length).toBe(before);
  });

  it('publishes once the network is back', async () => {
    const t = await setup();
    t.api.offline = true;
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    await t.at(2 * SEC);
    t.api.offline = false;
    await t.at(4 * SEC);
    expect(phase(await t.np())).toBe('published');
    expect(t.radio.advertising).toBe(true);
  });

  it('nextDueAt points at the next retry', () => {
    const { state } = step(IDLE, null, 0, null);
    expect(nextDueAt(state)).toBeNull();
    expect(nextDueAt({ ...IDLE, retry: { key: 'k', attempt: 1, nextAt: 2_000 } })).toBe(2_000);
  });
});

describe('music access (SPEC §6 "When access is missing")', () => {
  it('sharing cannot start without music access', async () => {
    const clock = new FakeClock();
    const radio = new FakeRadio(clock);
    const player = new FakeNowPlaying();
    player.access = 'denied';
    const sharing = new Sharing({
      radio,
      api: new FakeApi(clock),
      nowPlaying: player,
      allowedSources: async () => null,
      store: new MemoryStore(),
      clock,
      strings,
    });
    await expect(sharing.start(3)).rejects.toBeInstanceOf(MusicAccessError);
    expect(radio.calls).toEqual([]);
  });

  it('access revoked while sharing stops the session and says why', async () => {
    const t = await setup();
    t.player.play('Song A', 'Band', { positionMs: 20 * SEC });
    await t.at(0);
    t.player.access = 'denied';
    await t.at(30 * SEC);
    const s = await t.sharing.state();
    expect(s.active).toBe(false);
    expect(s.stopReason).toBe('music_access');
    expect(t.radio.getState().sharing).toBe(false);
    expect(t.deletes()).toBe(1);
  });
});
