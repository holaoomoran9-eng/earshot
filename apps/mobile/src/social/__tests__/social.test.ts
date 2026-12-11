import { DEFAULT_SHARING_HOURS } from '@earshot/protocol';
import { deleteMyData } from '../deleteMyData';
import { purgeLocalHistory } from '../history';
import { inSyncKey } from '../inSync';
import { ReactionNotifier } from '../notifier';
import { openInLink, searchQuery } from '../openIn';
import { ReachHistory } from '../reach';
import { AlreadyReactedError, Social } from '../social';
import { Settings } from '../../settings/settings';
import { Sharing } from '../../sharing/sharing';
import {
  FakeApi,
  FakeClock,
  FakeNowPlaying,
  FakeRadio,
  MemoryStore,
  strings,
} from '../../sharing/testing/fakes';
import { ClearableStore, FakeSocialApi, MemoryEncounters, MemoryInbox } from '../testing/memory';

const DAY = 86_400_000;
const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
const track = { title: 'Kite Season', artist: 'Halden' };

describe('encounter actions', () => {
  async function setup() {
    const api = new FakeSocialApi();
    const enc = new MemoryEncounters();
    await enc.add({ encounterRef: 'ref1', track, seenAt: NOW });
    return { api, enc, social: new Social(api, enc) };
  }

  it('sends one reaction per encounter and remembers it', async () => {
    const { api, enc, social } = await setup();
    await social.react('ref1', 'love');
    expect((await enc.get('ref1'))?.reactionSent).toBe('love');
    await expect(social.react('ref1', 'fire')).rejects.toBeInstanceOf(AlreadyReactedError);
    expect(api.calls.map((c) => c.name)).toEqual(['react']);
  });

  it('does not mark a reaction sent when the call fails', async () => {
    const { api, enc, social } = await setup();
    api.fail = true;
    await expect(social.react('ref1', 'love')).rejects.toThrow();
    expect((await enc.get('ref1'))?.reactionSent).toBeNull();
  });

  it('hide is local; block and report call the backend and hide the item', async () => {
    const { api, enc, social } = await setup();
    await enc.add({ encounterRef: 'ref2', track, seenAt: NOW });
    await enc.add({ encounterRef: 'ref3', track, seenAt: NOW });
    await social.hide('ref1');
    await social.block('ref2');
    await social.report('ref3', 'offensive');
    expect(await enc.list()).toEqual([]);
    expect(api.calls).toEqual([
      { name: 'block', args: ['ref2'] },
      { name: 'report', args: ['ref3', 'offensive'] },
    ]);
  });
});

describe('auto-off and local history (fake clock)', () => {
  it('auto-off ends the session at the chosen time, even with the app untouched', async () => {
    const clock = new FakeClock(NOW);
    const radio = new FakeRadio(clock);
    const api = new FakeApi(clock);
    const sharing = new Sharing({
      radio,
      api,
      nowPlaying: new FakeNowPlaying(),
      allowedSources: async () => null,
      store: new MemoryStore(),
      clock,
      strings,
    });
    await sharing.start(DEFAULT_SHARING_HOURS);
    clock.advance(DEFAULT_SHARING_HOURS * 60 * MIN - 1);
    await sharing.tick();
    expect((await sharing.state()).active).toBe(true);
    clock.advance(1);
    await sharing.tick();
    const s = await sharing.state();
    expect(s.active).toBe(false);
    expect(s.stopReason).toBe('expired');
    expect(radio.getState().sharing).toBe(false);
  });

  it('deletes encounters older than the history length and inbox items after 30 days', async () => {
    const encounters = new MemoryEncounters();
    const inbox = new MemoryInbox();
    for (const [ref, age] of [
      ['new', 1 * DAY],
      ['week', 7 * DAY + 1],
      ['month', 30 * DAY + 1],
    ] as const)
      await encounters.add({ encounterRef: ref, track, seenAt: NOW - age });
    await inbox.add([
      { id: 'a', kind: 'love', track, at: new Date(NOW - 29 * DAY).toISOString() },
      { id: 'b', kind: 'fire', track, at: new Date(NOW - 31 * DAY).toISOString() },
    ]);
    expect(await purgeLocalHistory({ encounters, inbox }, NOW, 30)).toEqual({
      encounters: 1,
      inbox: 1,
    });
    expect((await encounters.list()).map((e) => e.encounterRef)).toEqual(['new', 'week']);
    await purgeLocalHistory({ encounters, inbox }, NOW, 7);
    expect((await encounters.list()).map((e) => e.encounterRef)).toEqual(['new']);
    expect((await inbox.list()).map((i) => i.id)).toEqual(['a']);
  });
});

describe('Delete my data', () => {
  async function setup() {
    const clock = new FakeClock(NOW);
    const radio = new FakeRadio(clock);
    const sharing = new Sharing({
      radio,
      api: new FakeApi(clock),
      nowPlaying: new FakeNowPlaying(),
      allowedSources: async () => null,
      store: new MemoryStore(),
      clock,
      strings,
    });
    await sharing.start(3);
    radio.tokens = [{ token: 'a'.repeat(20), validFrom: NOW, validTo: NOW + 900_000 }];
    radio.queue.push({ token: 'b'.repeat(20), seenAt: NOW, rssi: -50 });
    const encounters = new MemoryEncounters();
    await encounters.add({ encounterRef: 'r', track, seenAt: NOW });
    const inbox = new MemoryInbox();
    await inbox.add([{ id: 'x', kind: 'love', track, at: new Date(NOW).toISOString() }]);
    const settings = new ClearableStore();
    await new Settings(settings).update({ onboarded: true, historyDays: 90 });
    let secret: string | null = 'secret';
    const api = new FakeSocialApi();
    const wiped: string[] = [];
    const deps = {
      api,
      stopSharing: () => sharing.reset(),
      wipeRadio: () => {
        wiped.push('radio');
        radio.tokens = [];
        radio.queue = [];
      },
      wipeNowPlaying: () => {
        wiped.push('nowPlaying');
      },
      encounters,
      inbox,
      settings,
      forgetSecret: async () => {
        secret = null;
      },
    };
    return { deps, api, radio, encounters, inbox, settings, sharing, wiped, secret: () => secret };
  }

  it('calls the backend, then wipes every local store including the native token table and queue', async () => {
    const t = await setup();
    await deleteMyData(t.deps);
    expect(t.api.calls.map((c) => c.name)).toEqual(['deleteDevice']);
    expect(t.radio.getState().sharing).toBe(false);
    expect(t.wiped).toEqual(['radio', 'nowPlaying']);
    expect(t.radio.tokens).toEqual([]);
    expect(t.radio.queue).toEqual([]);
    expect(t.encounters.rows.size).toBe(0);
    expect(t.inbox.rows.size).toBe(0);
    expect(t.settings.data.size).toBe(0);
    expect((await new Settings(t.settings).get()).onboarded).toBe(false);
    expect(t.secret()).toBeNull();
  });

  it('keeps everything when the backend call fails, so the user can retry', async () => {
    const t = await setup();
    t.api.fail = true;
    await expect(deleteMyData(t.deps)).rejects.toThrow();
    expect(t.encounters.rows.size).toBe(1);
    expect(t.secret()).toBe('secret');
    expect(t.radio.queue).toHaveLength(1);
  });
});

describe('reactions notification', () => {
  const r = (id: string) => ({ id, kind: 'love' as const, track, at: new Date(NOW).toISOString() });
  function setup() {
    const sent: string[] = [];
    const n = new ReactionNotifier(
      new MemoryStore(),
      { notify: (_t, body) => sent.push(body) },
      {
        title: 'Earshot',
        one: (t) => `Someone nearby reacted to ${t}`,
        many: (k) => `${k} echoes`,
      },
    );
    return { n, sent };
  }

  it('notifies at most once per 10 minutes, grouping what arrived in between', async () => {
    const { n, sent } = setup();
    await n.onReactions([r('1')], NOW, true);
    await n.onReactions([r('2')], NOW + 2 * MIN, true);
    await n.onReactions([r('3')], NOW + 5 * MIN, true);
    expect(sent).toEqual(['Someone nearby reacted to Kite Season']);
    await n.onReactions([], NOW + 10 * MIN, true);
    expect(sent).toEqual(['Someone nearby reacted to Kite Season', '2 echoes']);
    await n.onReactions([], NOW + 30 * MIN, true);
    expect(sent).toHaveLength(2);
  });

  it('never notifies when reactions are switched off', async () => {
    const { n, sent } = setup();
    await n.onReactions([r('1'), r('2')], NOW, false);
    await n.onReactions([], NOW + 20 * MIN, true);
    expect(sent).toEqual([]);
  });
});

describe('In sync', () => {
  it('matches the published track, ignoring case and spacing, once per track', () => {
    expect(inSyncKey(track, null, [])).toBeNull();
    expect(inSyncKey(track, { title: 'Other', artist: 'Halden' }, [])).toBeNull();
    const key = inSyncKey(track, { title: ' kite season', artist: 'HALDEN' }, []);
    expect(key).not.toBeNull();
    expect(inSyncKey(track, track, [key!])).toBeNull();
  });

  it('matches catalogue text against the player text this phone published', () => {
    const caught = { title: 'Here Comes the Sun', artist: 'The Beatles' };
    const published = { title: 'Here Comes The Sun - Remastered 2009', artist: 'The Beatles' };
    expect(inSyncKey(caught, published, [])).not.toBeNull();
  });
});

describe('Open in links (SPEC §9)', () => {
  const t = { title: 'Salt & Neon', artist: 'Ouma' };
  it('builds each search link with an encoded "artist title" query', () => {
    expect(searchQuery(t)).toBe('Ouma Salt & Neon');
    expect(openInLink('spotify', t)).toBe(
      'https://open.spotify.com/search/Ouma%20Salt%20%26%20Neon',
    );
    expect(openInLink('youtubeMusic', t)).toBe(
      'https://music.youtube.com/search?q=Ouma%20Salt%20%26%20Neon',
    );
    expect(openInLink('appleMusic', t)).toBe(
      'https://music.apple.com/search?term=Ouma%20Salt%20%26%20Neon',
    );
    expect(openInLink('deezer', t)).toBe('https://www.deezer.com/search/Ouma%20Salt%20%26%20Neon');
  });
});

describe('reach week (local daily totals)', () => {
  it('keeps the last value per day and lays out Monday to Sunday', async () => {
    const reach = new ReachHistory(new MemoryStore());
    // Wednesday 9 Dec 2026, local noon.
    const wed = new Date(2026, 11, 9, 12).getTime();
    await reach.record(wed - 2 * DAY, 9);
    await reach.record(wed - DAY, 10);
    await reach.record(wed - DAY, 15);
    await reach.record(wed, 23);
    const week = await reach.week(wed);
    expect(week.map((d) => d.count)).toEqual([9, 15, 23, null, null, null, null]);
    expect(week.findIndex((d) => d.today)).toBe(2);
    expect(week.filter((d) => d.future)).toHaveLength(4);
  });
});
