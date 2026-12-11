/**
 * Interfaces the sharing logic depends on. Code in src/sharing imports neither React nor the
 * native modules: it receives these and is tested with fakes and a fake clock (SPEC §11).
 */
import type {
  NativeRadioConfig,
  NativeRadioState,
  NativeSighting,
  NativeToken,
} from '../../modules/earshot-radio/src/EarshotRadioModule';
import type {
  InboxResponse,
  NowPlayingRequest,
  NowPlayingResponse,
  ResolveResponse,
  Sighting,
  TokensResponse,
} from '@earshot/protocol';

export type { NativeRadioConfig, NativeRadioState, NativeSighting, NativeToken };

export interface RadioPort {
  getState(): NativeRadioState;
  startSharing(
    config: NativeRadioConfig,
    sharingUntil: number | null,
    notificationText: string,
  ): void;
  stopSharing(): void;
  setTokens(tokens: NativeToken[], serverOffsetMs: number): void;
  setAdvertising(enabled: boolean, notificationText: string): void;
  setPaused(paused: boolean): void;
  drainSightings(max: number): NativeSighting[];
}

export interface CallOptions {
  /** Abort the request after this many ms. */
  timeoutMs?: number;
}

export interface ApiPort {
  issueTokens(o?: CallOptions): Promise<TokensResponse>;
  putNowPlaying(body: NowPlayingRequest, o?: CallOptions): Promise<NowPlayingResponse>;
  deleteNowPlaying(o?: CallOptions): Promise<void>;
  resolve(sightings: Sighting[], o?: CallOptions): Promise<ResolveResponse>;
  inbox(cursor: string | null, o?: CallOptions): Promise<InboxResponse>;
}

export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Clock {
  /** Device time, ms. */
  now(): number;
}

export type MusicAccess = 'granted' | 'denied' | 'undetermined';

/** The earshot-now-playing module as tick() sees it (SPEC §6). */
export interface NowPlayingPort {
  getCurrent(): Promise<import('./nowPlaying').NowPlayingReading | null>;
  getAccess(): Promise<MusicAccess>;
}
