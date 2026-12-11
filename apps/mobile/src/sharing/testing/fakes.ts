import type {
  InboxResponse,
  NowPlayingResponse,
  ResolveResponse,
  ResolveResult,
} from '@earshot/protocol';
import type {
  ApiPort,
  CallOptions,
  Clock,
  KeyValueStore,
  MusicAccess,
  NativeRadioConfig,
  NativeRadioState,
  NativeSighting,
  NativeToken,
  NowPlayingPort,
  RadioPort,
} from '../ports';
import type { NowPlayingReading } from '../nowPlaying';
import type { SharingStrings } from '../sharing';

export const T0 = Date.UTC(2026, 11, 9, 12, 3, 10);
const SLOT = 900_000;

export class FakeClock implements Clock {
  constructor(public t = T0) {}
  now() {
    return this.t;
  }
  advance(ms: number) {
    this.t += ms;
  }
}

/** Records every call; computes slotsCovered from the tokens it was given. */
export class FakeRadio implements RadioPort {
  calls: string[] = [];
  sharing = false;
  paused = false;
  sharingUntil: number | null = null;
  advertising = false;
  tokens: NativeToken[] = [];
  offset = 0;
  queue: NativeSighting[] = [];
  constructor(private clock: Clock) {}

  getState(): NativeRadioState {
    const now = this.clock.now() + this.offset;
    return {
      bluetooth: 'on',
      permission: 'granted',
      sharing: this.sharing && (this.sharingUntil === null || now < this.sharingUntil),
      paused: this.paused,
      sharingUntil: this.sharingUntil,
      advertisingEnabled: this.advertising,
      advertising: this.advertising,
      scanning: this.sharing && !this.paused,
      canAdvertise: true,
      currentToken: null,
      slotsCovered: this.tokens.filter((t) => t.validTo > now).length,
      queueSize: this.queue.length,
      serverOffsetMs: this.offset,
      lastError: null,
      counters: {},
    };
  }
  startSharing(_c: NativeRadioConfig, until: number | null) {
    this.calls.push('startSharing');
    this.sharing = true;
    this.sharingUntil = until;
  }
  stopSharing() {
    this.calls.push('stopSharing');
    this.sharing = false;
    this.paused = false;
    this.advertising = false;
  }
  setTokens(tokens: NativeToken[], offset: number) {
    this.calls.push('setTokens');
    this.tokens = tokens;
    this.offset = offset;
  }
  setPaused(paused: boolean) {
    this.calls.push(`setPaused:${paused}`);
    this.paused = paused;
  }
  setAdvertising(enabled: boolean) {
    this.calls.push(`setAdvertising:${enabled}`);
    this.advertising = enabled;
  }
  drainSightings(max: number) {
    this.calls.push('drainSightings');
    return this.queue.splice(0, max);
  }
}

export function tokensFrom(start: number, count: number) {
  const first = Math.floor(start / SLOT) * SLOT;
  return Array.from({ length: count }, (_, i) => ({
    token: (i + 1).toString(16).padStart(20, '0'),
    validFrom: new Date(first + i * SLOT).toISOString(),
    validTo: new Date(first + (i + 1) * SLOT).toISOString(),
  }));
}

type Resolver = (s: { token: string; seenAt: string }) => ResolveResult;

export class FakeApi implements ApiPort {
  calls: { name: string; arg?: unknown; timeoutMs?: number }[] = [];
  offline = false;
  /** Simulated round trip per call, applied to the fake clock. */
  latencyMs = 0;
  /** How far the server clock is ahead of the device clock. */
  serverSkewMs = 0;
  resolver: Resolver = () => ({ status: 'none' });
  nowPlaying: NowPlayingResponse = { status: 'shared' };
  inboxResponse: InboxResponse = { reactions: [], reachedToday: 0, cursor: null };
  constructor(private clock: FakeClock) {}

  private async call(name: string, o?: CallOptions, arg?: unknown) {
    this.calls.push({ name, arg, timeoutMs: o?.timeoutMs });
    this.clock.advance(this.latencyMs);
    if (this.offline) throw new Error('Network request failed');
  }
  names() {
    return this.calls.map((c) => c.name);
  }
  async issueTokens(o?: CallOptions) {
    // The server stamps its time halfway through the round trip.
    const stamped = this.clock.now() + this.latencyMs / 2 + this.serverSkewMs;
    await this.call('issueTokens', o);
    return { serverTime: new Date(stamped).toISOString(), tokens: tokensFrom(stamped, 96) };
  }
  async putNowPlaying(body: unknown, o?: CallOptions) {
    await this.call('putNowPlaying', o, body);
    return this.nowPlaying;
  }
  async deleteNowPlaying(o?: CallOptions) {
    await this.call('deleteNowPlaying', o);
  }
  async resolve(
    sightings: { token: string; seenAt: string }[],
    o?: CallOptions,
  ): Promise<ResolveResponse> {
    await this.call('resolve', o, sightings);
    return { results: sightings.map(this.resolver) };
  }
  async inbox(cursor: string | null, o?: CallOptions) {
    await this.call('inbox', o, cursor);
    return this.inboxResponse;
  }
}

export class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  async get<T>(k: string) {
    const v = this.data.get(k);
    return v === undefined ? null : (JSON.parse(v) as T);
  }
  async set<T>(k: string, v: T) {
    this.data.set(k, JSON.stringify(v));
  }
  async delete(k: string) {
    this.data.delete(k);
  }
}

export const strings: SharingStrings = {
  notificationTitle: 'Earshot',
  notificationStop: 'Stop',
  channelName: 'Sharing status',
  notificationPause: 'Pause',
  notificationResume: 'Resume',
  notificationPaused: 'Paused',
  notificationWaiting: 'Waiting for music',
  notificationSharing: (t) => `Sharing: ${t}`,
};

export function sighting(token: string, seenAt: number, rssi = -60): NativeSighting {
  return { token, seenAt, rssi };
}

export const tok = (n: number) => `a${n.toString(16).padStart(19, '0')}`;

/** A music player the test drives by hand. */
export class FakeNowPlaying implements NowPlayingPort {
  calls: string[] = [];
  access: MusicAccess = 'granted';
  current: NowPlayingReading | null = null;
  async getCurrent() {
    this.calls.push('getCurrent');
    return this.current;
  }
  async getAccess() {
    this.calls.push('getAccess');
    return this.access;
  }
  /** Starts a track in a player; `positionMs` defaults to 0. */
  play(title: string, artist: string, extra: Partial<NowPlayingReading> = {}): NowPlayingReading {
    this.current = {
      title,
      artist,
      album: null,
      durationMs: 200_000,
      positionMs: 0,
      isPlaying: true,
      isAdvertisement: false,
      source: 'com.spotify.music',
      ...extra,
    };
    return this.current;
  }
  pause() {
    if (this.current) this.current = { ...this.current, isPlaying: false };
  }
}
