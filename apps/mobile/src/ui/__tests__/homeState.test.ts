import { IDLE } from '../../sharing/nowPlaying';
import type { NativeRadioState } from '../../sharing/ports';
import { INITIAL_STATE, type SharingState } from '../../sharing/sharing';
import { homeState, type HomeInput } from '../homeState';

const NOW = Date.UTC(2026, 11, 9, 12);
const track = { title: 'Kite Season', artist: 'Halden' };
const radio: NativeRadioState = {
  bluetooth: 'on',
  permission: 'granted',
  sharing: true,
  paused: false,
  sharingUntil: null,
  advertisingEnabled: false,
  advertising: false,
  scanning: true,
  canAdvertise: true,
  currentToken: null,
  slotsCovered: 96,
  queueSize: 0,
  serverOffsetMs: 0,
  lastError: null,
  counters: {},
};
const on: SharingState = { ...INITIAL_STATE, active: true };

function input(over: Partial<HomeInput> = {}): HomeInput {
  return {
    platform: 'android',
    session: on,
    radio,
    access: 'granted',
    permissionRefused: false,
    forceQuit: false,
    ...over,
  };
}
const kinds = (i: Partial<HomeInput>) => homeState(input(i)).notices.map((n) => n.kind);

describe('home states (SPEC §9)', () => {
  it('Bluetooth off', () => {
    expect(kinds({ radio: { ...radio, bluetooth: 'off' } })).toEqual(['bluetooth_off']);
  });

  it('Bluetooth permission denied', () => {
    expect(kinds({ radio: { ...radio, permission: 'denied' } })).toEqual(['permission_denied']);
    expect(kinds({ session: INITIAL_STATE, permissionRefused: true })).toEqual([
      'permission_denied',
    ]);
  });

  it('music access missing', () => {
    expect(homeState(input({ session: INITIAL_STATE, access: 'denied' })).notices).toEqual([
      { kind: 'music_access_missing', access: 'denied' },
    ]);
  });

  it('Android phone that cannot broadcast (discover-only)', () => {
    expect(kinds({ radio: { ...radio, canAdvertise: false } })).toEqual(['cannot_broadcast']);
  });

  it('offline, with the number of sightings waiting', () => {
    const s = homeState(
      input({
        session: {
          ...on,
          lastError: 'Network request failed',
          pending: [{ token: 'a'.repeat(20), seenAt: NOW, pendingRuns: 0 }],
        },
        radio: { ...radio, queueSize: 2 },
      }),
    );
    expect(s.notices).toEqual([{ kind: 'offline', waiting: 3 }]);
  });

  it('sharing on, nothing playing; on iPhone it says Apple Music only', () => {
    expect(homeState(input()).broadcast).toEqual({
      kind: 'nothing_playing',
      iphoneAppleMusicOnly: false,
    });
    expect(homeState(input({ platform: 'ios' })).broadcast).toEqual({
      kind: 'nothing_playing',
      iphoneAppleMusicOnly: true,
    });
  });

  it('iPhone: the app was force-quit while sharing', () => {
    expect(kinds({ platform: 'ios', session: INITIAL_STATE, forceQuit: true })).toEqual([
      'force_quit',
    ]);
  });

  it('track not shared, with the reason from the backend', () => {
    const s = homeState(
      input({
        session: { ...on, np: { ...IDLE, notShared: { track, reason: 'not_in_catalogue' } } },
      }),
    );
    expect(s.broadcast).toEqual({ kind: 'not_shared', reason: 'not_in_catalogue' });
  });

  it('sharing a track, about to share, paused player, paused session', () => {
    const published = {
      ...on,
      np: {
        ...IDLE,
        published: { track, status: 'shared' as const, refreshedAt: NOW, pausedAt: null },
      },
    };
    expect(homeState(input({ session: published })).broadcast).toEqual({
      kind: 'sharing',
      ...track,
      pausedPlayer: false,
    });
    expect(
      homeState(input({ session: { ...on, np: { ...IDLE, candidate: { track, since: NOW } } } }))
        .broadcast.kind,
    ).toBe('about_to_share');
    const paused = homeState(input({ session: published, radio: { ...radio, paused: true } }));
    expect(paused.air).toBe('paused');
  });

  it('sharing off, and why the last session stopped', () => {
    expect(homeState(input({ session: INITIAL_STATE })).air).toBe('off');
    expect(kinds({ session: { ...INITIAL_STATE, stopReason: 'expired' } })).toEqual(['stopped']);
    expect(kinds({ session: { ...INITIAL_STATE, stopReason: 'user' } })).toEqual([]);
  });
});
