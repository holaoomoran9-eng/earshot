/**
 * `musicbrainz` catalogue mode (SPEC §7, rules 2 to 7): a lookup in `catalog_tracks`, and on a
 * miss an in-process queue drained by one worker at no more than one request per second.
 */
import { and, eq, isNull, or } from 'drizzle-orm';
import type { Clock } from '../clock.ts';
import type { Db } from '../db/client.ts';
import { catalogTracks, plays } from '../db/schema.ts';
import type { Scheduler } from '../scheduler.ts';
import type { Catalog, CatalogDecision, CatalogRequest } from './catalog.ts';
import {
  type CatalogMatch,
  type MusicBrainzClient,
  type Unavailable,
  pickMatch,
} from './musicbrainz.ts';

const DAY_MS = 24 * 3_600_000;

export const CATALOG_LIMITS = {
  /** Rule 3: one entry per norm_key, at most this many. */
  queueCapacity: 10_000,
  /** Rule 4: at most one request per second, cover-art HEADs included. */
  requestIntervalMs: 1_000,
  /** Rule 7: a key is given up after this many failed attempts... */
  maxAttempts: 3,
  /** ...and looked up again after this long. */
  failedRecheckMs: DAY_MS,
  /** A clean miss is looked up again after 30 days (SPEC §8). */
  unmatchedRecheckMs: 30 * DAY_MS,
  /** First 503 back-off; it doubles on each further failure of the same key. */
  backoffBaseMs: 5_000,
} as const;

interface Entry {
  normKey: string;
  artist: string;
  title: string;
  stage: 'search' | 'cover';
  attempts: number;
  match?: CatalogMatch;
}

export interface MusicBrainzCatalogOptions {
  queueCapacity?: number;
  /** Called with the error name only: track text never reaches the logs. */
  onError?: (errName: string) => void;
}

export class MusicBrainzCatalog implements Catalog {
  readonly mode = 'musicbrainz' as const;
  private readonly queue = new Map<string, Entry>();
  private readonly capacity: number;
  private cancelTimer: (() => void) | null = null;
  private busy = false;
  private stopped = false;
  /** Earliest time the next request may leave. */
  private nextAt = 0;

  constructor(
    private readonly db: Db,
    private readonly client: MusicBrainzClient,
    private readonly clock: Clock,
    private readonly scheduler: Scheduler,
    private readonly options: MusicBrainzCatalogOptions = {},
  ) {
    this.capacity = options.queueCapacity ?? CATALOG_LIMITS.queueCapacity;
  }

  /** Number of keys waiting, the one being worked on included. */
  get queued(): number {
    return this.queue.size;
  }

  async classify(request: CatalogRequest): Promise<CatalogDecision> {
    const [row] = await this.db
      .select()
      .from(catalogTracks)
      .where(eq(catalogTracks.normKey, request.normKey))
      .limit(1);
    if (row?.status === 'matched') return { matchStatus: 'matched', catalogTrackId: row.id };
    const now = this.clock.now().getTime();
    if (row) {
      const recheckAt =
        row.recheckAt?.getTime() ?? row.checkedAt.getTime() + CATALOG_LIMITS.unmatchedRecheckMs;
      if (now < recheckAt) {
        return { matchStatus: 'unmatched', catalogTrackId: row.id, reason: 'not_in_catalogue' };
      }
    }
    return this.enqueue(request);
  }

  private enqueue(request: CatalogRequest): CatalogDecision {
    if (!this.queue.has(request.normKey)) {
      if (this.queue.size >= this.capacity) {
        return { matchStatus: 'unmatched', catalogTrackId: null, reason: 'catalogue_busy' };
      }
      this.queue.set(request.normKey, { ...request, stage: 'search', attempts: 0 });
      this.kick();
    }
    return { matchStatus: 'pending', catalogTrackId: null };
  }

  /** Re-queues the open plays left pending by a restart (the queue lives in memory). */
  async start(): Promise<void> {
    this.stopped = false;
    const rows = await this.db
      .selectDistinctOn([plays.normKey], {
        normKey: plays.normKey,
        artist: plays.rawArtist,
        title: plays.rawTitle,
      })
      .from(plays)
      .where(and(eq(plays.matchStatus, 'pending'), isNull(plays.endedAt)));
    for (const r of rows) this.enqueue(r);
  }

  stop(): void {
    this.stopped = true;
    this.cancelTimer?.();
    this.cancelTimer = null;
  }

  private kick(): void {
    if (this.stopped || this.busy || this.cancelTimer || this.queue.size === 0) return;
    const wait = Math.max(0, this.nextAt - this.clock.now().getTime());
    this.cancelTimer = this.scheduler.schedule(() => this.step(), wait);
  }

  /** Sends one request for the entry at the head of the queue. */
  private async step(): Promise<void> {
    this.cancelTimer = null;
    const entry = this.queue.values().next().value;
    if (!entry || this.stopped) return;
    this.busy = true;
    try {
      this.nextAt = this.clock.now().getTime() + CATALOG_LIMITS.requestIntervalMs;
      await this.work(entry);
    } catch (e) {
      // A database error: drop the key. The next refresh of a pending play queues it again.
      this.queue.delete(entry.normKey);
      this.options.onError?.((e as Error).name);
    } finally {
      this.busy = false;
      this.kick();
    }
  }

  private async work(entry: Entry): Promise<void> {
    if (entry.stage === 'search') {
      const found = await this.client.searchRecording(entry.artist, entry.title);
      if (found.kind === 'unavailable') {
        if (this.failed(entry, found)) await this.settle(entry, null, null, 'failed');
        return;
      }
      const match = pickMatch(found.recordings, entry.artist);
      if (!match) return this.settle(entry, null, null, 'miss');
      if (!match.releaseId) return this.settle(entry, match, null, 'match');
      entry.match = match;
      entry.stage = 'cover';
      entry.attempts = 0;
      return;
    }
    const match = entry.match!;
    const cover = await this.client.coverArt(match.releaseId!);
    if (cover.kind === 'unavailable') {
      // The match stands; only the cover is given up.
      if (this.failed(entry, cover)) await this.settle(entry, match, null, 'match');
      return;
    }
    await this.settle(entry, match, cover.kind === 'found' ? cover.url : null, 'match');
  }

  /** Rule 7: backs off, and says whether the entry has used up its attempts. */
  private failed(entry: Entry, outcome: Unavailable): boolean {
    entry.attempts += 1;
    const backoff = Math.max(
      outcome.retryAfterMs ?? 0,
      CATALOG_LIMITS.backoffBaseMs * 2 ** (entry.attempts - 1),
    );
    this.nextAt = Math.max(this.nextAt, this.clock.now().getTime() + backoff);
    return entry.attempts >= CATALOG_LIMITS.maxAttempts;
  }

  /** Stores the outcome and settles every play waiting on this key, in one transaction. */
  private async settle(
    entry: Entry,
    match: CatalogMatch | null,
    artworkUrl: string | null,
    outcome: 'match' | 'miss' | 'failed',
  ): Promise<void> {
    const now = this.clock.now();
    const row = match
      ? {
          status: 'matched' as const,
          title: match.title,
          artist: match.artist,
          album: match.album,
          recordingId: match.recordingId,
          releaseId: match.releaseId,
          artworkUrl,
          checkedAt: now,
          recheckAt: null,
        }
      : {
          status: 'unmatched' as const,
          title: null,
          artist: null,
          album: null,
          recordingId: null,
          releaseId: null,
          artworkUrl: null,
          checkedAt: now,
          recheckAt: new Date(
            now.getTime() +
              (outcome === 'failed'
                ? CATALOG_LIMITS.failedRecheckMs
                : CATALOG_LIMITS.unmatchedRecheckMs),
          ),
        };
    await this.db.transaction(async (tx) => {
      const [stored] = await tx
        .insert(catalogTracks)
        .values({ normKey: entry.normKey, ...row })
        .onConflictDoUpdate({ target: catalogTracks.normKey, set: row })
        .returning({ id: catalogTracks.id });
      await tx
        .update(plays)
        .set({ matchStatus: row.status, catalogTrackId: stored!.id })
        .where(
          and(
            eq(plays.normKey, entry.normKey),
            or(
              eq(plays.matchStatus, 'pending'),
              // Plays turned away while the queue was full.
              and(eq(plays.matchStatus, 'unmatched'), isNull(plays.catalogTrackId)),
            ),
          ),
        );
    });
    this.queue.delete(entry.normKey);
  }
}
