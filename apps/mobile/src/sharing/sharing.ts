import {
  CONNECT_RETRIES,
  CONNECT_TIMEOUT_MS,
  EARSHOT_HELLO_CHAR_UUID,
  EARSHOT_SERVICE_UUID,
  EARSHOT_TOKEN_CHAR_UUID,
  INBOX_POLL_INTERVAL_MS,
  MAX_CONNECT_ATTEMPTS_PER_MINUTE,
  MAX_SIGHTINGS_PER_RESOLVE,
  MIN_RSSI,
  PAYLOAD_BYTES,
  PENDING_MAX_RETRIES,
  PLAY_REFRESH_MS,
  PROTOCOL_VERSION,
  REFILL_BELOW,
  RESOLVE_INTERVAL_MS,
  RESOLVE_WINDOW_SECONDS,
  RETENTION,
  SCAN_RESTART_MS,
  SLOT_SECONDS,
  TICK_NETWORK_BUDGET_MS,
  type InboxReaction,
  type NowPlayingRequest,
  type Track,
} from '@earshot/protocol';
import type { ApiPort, Clock, KeyValueStore, NativeRadioConfig, RadioPort } from './ports';

export interface SharingStrings {
  notificationTitle: string;
  notificationStop: string;
  channelName: string;
  notificationWaiting: string;
  notificationSharing: (title: string) => string;
}

export interface ResolvedCatch {
  encounterRef: string;
  track: Track;
  /** Server time, ms. */
  seenAt: number;
}

export interface SharingDeps {
  radio: RadioPort;
  api: ApiPort;
  store: KeyValueStore;
  clock: Clock;
  strings: SharingStrings;
  onResolved?: (c: ResolvedCatch) => void | Promise<void>;
  onInbox?: (reactions: InboxReaction[], reachedToday: number) => void | Promise<void>;
}

interface PendingSighting {
  token: string;
  /** Server time, ms. */
  seenAt: number;
  /** Runs that answered `pending`. */
  pendingRuns: number;
}

export interface SharingState {
  active: boolean;
  /** Server time, ms; null = until turned off. */
  sharingUntil: number | null;
  serverOffsetMs: number;
  /** M2: a test track published from Diagnostics. M3 replaces it with the now-playing machine. */
  testTrack: NowPlayingRequest | null;
  published: { title: string; artist: string; refreshedAt: number } | null;
  notShared: string | null;
  pending: PendingSighting[];
  inboxCursor: string | null;
  lastInboxPoll: number | null;
  reachedToday: number;
  lastError: string | null;
  lastTickAt: number | null;
}

export const INITIAL_STATE: SharingState = {
  active: false,
  sharingUntil: null,
  serverOffsetMs: 0,
  testTrack: null,
  published: null,
  notShared: null,
  pending: [],
  inboxCursor: null,
  lastInboxPoll: null,
  reachedToday: 0,
  lastError: null,
  lastTickAt: null,
};

const STATE_KEY = 'sharing.state';
const WINDOW_MS = RESOLVE_WINDOW_SECONDS * 1000;

/** Native radio configuration, built only from packages/protocol (SPEC §2 rule 7). */
export function radioConfig(strings: SharingStrings): NativeRadioConfig {
  return {
    serviceUuid: EARSHOT_SERVICE_UUID,
    tokenCharUuid: EARSHOT_TOKEN_CHAR_UUID,
    helloCharUuid: EARSHOT_HELLO_CHAR_UUID,
    payloadVersion: PROTOCOL_VERSION,
    payloadLength: PAYLOAD_BYTES,
    minRssi: MIN_RSSI,
    connectTimeoutMs: CONNECT_TIMEOUT_MS,
    maxConnectsPerMinute: MAX_CONNECT_ATTEMPTS_PER_MINUTE,
    connectRetries: CONNECT_RETRIES,
    slotMs: SLOT_SECONDS * 1000,
    sightingMaxAgeMs: RETENTION.sightingQueueSeconds * 1000,
    scanRestartMs: SCAN_RESTART_MS,
    tickIntervalMs: RESOLVE_INTERVAL_MS,
    notificationTitle: strings.notificationTitle,
    notificationStop: strings.notificationStop,
    channelName: strings.channelName,
  };
}

/** The network budget of one tick, so it fits in an iPhone background wake (SPEC §9). */
class Budget {
  private readonly deadline: number;
  constructor(private readonly clock: Clock) {
    this.deadline = clock.now() + TICK_NETWORK_BUDGET_MS;
  }
  get left(): number {
    return this.deadline - this.clock.now();
  }
  /** Call options for the next request: whatever budget is left. */
  call(): { timeoutMs: number } {
    return { timeoutMs: Math.max(1, this.left) };
  }
}

/** A step failed after changing state that must be kept (e.g. sightings already drained). */
class StepError extends Error {
  constructor(
    message: string,
    readonly state: SharingState,
  ) {
    super(message);
  }
}

export type TickStep = 'cutoff' | 'publish' | 'refill' | 'resolve' | 'inbox';

export interface TickReport {
  ran: boolean;
  steps: TickStep[];
}

/**
 * The sharing session and its repeatable tick() (SPEC §9). tick() is safe to call at any time
 * and any number of times; concurrent calls share one run.
 */
export class Sharing {
  private running: Promise<TickReport> | null = null;
  private cache: SharingState | null = null;

  constructor(private readonly d: SharingDeps) {}

  async state(): Promise<SharingState> {
    if (!this.cache)
      this.cache = { ...INITIAL_STATE, ...(await this.d.store.get<SharingState>(STATE_KEY)) };
    return this.cache;
  }

  private async save(s: SharingState): Promise<void> {
    this.cache = s;
    await this.d.store.set(STATE_KEY, s);
  }

  private serverNow(s: SharingState): number {
    return this.d.clock.now() + s.serverOffsetMs;
  }

  /** Turns sharing on for `hours`, or until turned off when null (SPEC §3 item 1). */
  async start(hours: number | null): Promise<void> {
    const s = await this.state();
    const until = hours === null ? null : this.serverNow(s) + hours * 3_600_000;
    await this.save({ ...s, active: true, sharingUntil: until, lastError: null });
    this.d.radio.startSharing(
      radioConfig(this.d.strings),
      until,
      this.d.strings.notificationWaiting,
    );
    await this.tick();
  }

  /** Turns everything off at once. Ending the play is part of the user's action. */
  async stop(): Promise<void> {
    await this.running?.catch(() => undefined);
    await this.stopNow();
  }

  private async stopNow(): Promise<void> {
    const s = await this.state();
    this.d.radio.stopSharing();
    await this.save({ ...s, active: false, sharingUntil: null, published: null, notShared: null });
    if (s.published)
      await this.d.api
        .deleteNowPlaying({ timeoutMs: TICK_NETWORK_BUDGET_MS })
        .catch(() => undefined);
  }

  /** Forget the whole session locally (Delete my data, Diagnostics reset). No network calls. */
  async reset(): Promise<void> {
    await this.running?.catch(() => undefined);
    this.d.radio.stopSharing();
    await this.save({ ...INITIAL_STATE });
  }

  /** Diagnostics (M2): publish or clear a test track instead of the real now-playing reader. */
  async setTestTrack(track: NowPlayingRequest | null): Promise<void> {
    const s = await this.state();
    await this.save({ ...s, testTrack: track });
    await this.tick();
  }

  tick(): Promise<TickReport> {
    if (!this.running) {
      this.running = this.run().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async run(): Promise<TickReport> {
    const steps: TickStep[] = [];
    let s = await this.state();
    // Off means off: no radio and no network calls while sharing is off (SPEC §10 rule 1).
    if (!s.active) return { ran: false, steps };
    const budget = new Budget(this.d.clock);
    s = { ...s, lastTickAt: this.d.clock.now() };

    // 1. Stop the session if sharingUntil has passed, or if it was stopped natively (notification).
    const radioState = this.d.radio.getState();
    const expired = s.sharingUntil !== null && this.serverNow(s) >= s.sharingUntil;
    if (expired || !radioState.sharing) {
      steps.push('cutoff');
      await this.save(s);
      await this.stopNow();
      return { ran: true, steps };
    }

    // Steps 2 to 5 run independently: a failure (offline, rate limit) is recorded and the next
    // step still runs. A step that fails part-way hands back the state it reached.
    let error: string | null = null;
    const attempt = async (step: (st: SharingState) => Promise<SharingState>) => {
      try {
        s = await step(s);
      } catch (e) {
        if (e instanceof StepError) s = e.state;
        error ??= e instanceof Error ? e.message : String(e);
      }
    };
    await attempt((st) => this.publishStep(st, budget, steps)); // 2. publish, refresh or end the play
    await attempt((st) => this.refillStep(st, budget, steps)); // 3. refill tokens
    await attempt((st) => this.resolveStep(st, budget, steps)); // 4. drain and resolve sightings
    await attempt((st) => this.inboxStep(st, budget, steps)); // 5. poll the inbox
    s = { ...s, lastError: error };
    await this.save(s);
    return { ran: true, steps };
  }

  private async publishStep(
    s: SharingState,
    budget: Budget,
    steps: TickStep[],
  ): Promise<SharingState> {
    const now = this.d.clock.now();
    const track = s.testTrack;
    if (!track) {
      if (!s.published) return s;
      steps.push('publish');
      this.d.radio.setAdvertising(false, this.d.strings.notificationWaiting);
      await this.d.api.deleteNowPlaying(budget.call());
      return { ...s, published: null, notShared: null };
    }
    const same = s.published?.title === track.title && s.published?.artist === track.artist;
    if (same && now - s.published!.refreshedAt < PLAY_REFRESH_MS) return s;
    steps.push('publish');
    const res = await this.d.api.putNowPlaying(track, budget.call());
    const shared = res.status === 'shared';
    this.d.radio.setAdvertising(
      shared,
      shared ? this.d.strings.notificationSharing(track.title) : this.d.strings.notificationWaiting,
    );
    return {
      ...s,
      published: shared ? { title: track.title, artist: track.artist, refreshedAt: now } : null,
      notShared: shared ? null : (res.reason ?? res.status),
    };
  }

  private async refillStep(
    s: SharingState,
    budget: Budget,
    steps: TickStep[],
  ): Promise<SharingState> {
    if (this.d.radio.getState().slotsCovered >= REFILL_BELOW || budget.left <= 0) return s;
    steps.push('refill');
    const sent = this.d.clock.now();
    const res = await this.d.api.issueTokens(budget.call());
    const received = this.d.clock.now();
    // Server time at the moment of receipt, assuming a symmetric round trip.
    const offset = Date.parse(res.serverTime) + (received - sent) / 2 - received;
    this.d.radio.setTokens(
      res.tokens.map((t) => ({
        token: t.token,
        validFrom: Date.parse(t.validFrom),
        validTo: Date.parse(t.validTo),
      })),
      offset,
    );
    return { ...s, serverOffsetMs: offset };
  }

  private async resolveStep(
    s: SharingState,
    budget: Budget,
    steps: TickStep[],
  ): Promise<SharingState> {
    const serverNow = this.serverNow(s);
    const known = new Set(s.pending.map((p) => p.token));
    const fresh = this.d.radio
      .drainSightings(10 * MAX_SIGHTINGS_PER_RESOLVE)
      .filter((x) => !known.has(x.token))
      .map((x) => ({ token: x.token, seenAt: x.seenAt, pendingRuns: 0 }));
    // Drop anything older than the resolve window: the server would answer expired.
    let pending = [...s.pending, ...fresh].filter((p) => serverNow - p.seenAt <= WINDOW_MS);
    if (pending.length === 0) return { ...s, pending };
    steps.push('resolve');

    const done = new Set<string>();
    const retry = new Map<string, PendingSighting>();
    let offset = 0;
    let error: string | null = null;
    try {
      while (offset < pending.length && budget.left > 0) {
        const batch = pending.slice(offset, offset + MAX_SIGHTINGS_PER_RESOLVE);
        offset += batch.length;
        const res = await this.d.api.resolve(
          batch.map((p) => ({ token: p.token, seenAt: new Date(p.seenAt).toISOString() })),
          budget.call(),
        );
        for (const [i, r] of res.results.entries()) {
          const p = batch[i];
          if (!p) continue;
          if (r.status === 'ok') {
            await this.d.onResolved?.({
              encounterRef: r.encounterRef,
              track: r.track,
              seenAt: p.seenAt,
            });
            done.add(p.token);
          } else if (r.status === 'pending' && p.pendingRuns < PENDING_MAX_RETRIES) {
            // Retried on the next three runs, then dropped (SPEC §5).
            retry.set(p.token, { ...p, pendingRuns: p.pendingRuns + 1 });
            done.add(p.token);
          } else {
            done.add(p.token);
          }
        }
      }
    } catch (e) {
      // Offline or the budget ran out: drained sightings must not be lost (SPEC §5).
      error = e instanceof Error ? e.message : String(e);
    }
    // Sightings not answered stay queued for the next tick.
    pending = pending.flatMap((p) =>
      retry.has(p.token) ? [retry.get(p.token)!] : done.has(p.token) ? [] : [p],
    );
    if (error) throw new StepError(error, { ...s, pending });
    return { ...s, pending };
  }

  private async inboxStep(
    s: SharingState,
    budget: Budget,
    steps: TickStep[],
  ): Promise<SharingState> {
    const now = this.d.clock.now();
    if (s.lastInboxPoll !== null && now - s.lastInboxPoll < INBOX_POLL_INTERVAL_MS) return s;
    if (budget.left <= 0) return s;
    steps.push('inbox');
    const res = await this.d.api.inbox(s.inboxCursor, budget.call());
    await this.d.onInbox?.(res.reactions, res.reachedToday);
    return { ...s, inboxCursor: res.cursor, lastInboxPoll: now, reachedToday: res.reachedToday };
  }
}
