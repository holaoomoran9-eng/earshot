import { and, desc, eq, gte, lte, or, sql } from 'drizzle-orm';
import {
  CLOCK_TOLERANCE_SECONDS,
  ENCOUNTER_REF_TTL_SECONDS,
  PLAY_TIMEOUT_MS,
  RESOLVE_WINDOW_SECONDS,
  RETENTION,
  type ResolveResult,
} from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import {
  beaconTokens,
  blocks,
  catalogTracks,
  dedupeKeys,
  plays,
  reachDaily,
} from '../db/schema.ts';
import { dedupeKey, sealEncounterRef } from './crypto.ts';
import { addMs, utcDay } from './time.ts';

export interface ResolveKeys {
  encounterRefKey: Buffer;
  dedupeKey: Buffer;
}

export type CatalogMode = 'passthrough' | 'musicbrainz';

const TOLERANCE_MS = CLOCK_TOLERANCE_SECONDS * 1000;
const WINDOW_MS = RESOLVE_WINDOW_SECONDS * 1000;

export async function isBlockedEitherWay(db: Db, a: string, b: string): Promise<boolean> {
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerDeviceId, a), eq(blocks.blockedDeviceId, b)),
        and(eq(blocks.blockerDeviceId, b), eq(blocks.blockedDeviceId, a)),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * One sighting, following SPEC §7 "Resolve": the first rule that applies wins. A result never
 * contains a device identifier, and `none` never says which rule produced it.
 */
export async function resolveOne(
  db: Db,
  keys: ResolveKeys,
  observer: string,
  sighting: { token: string; seenAt: string },
  now: Date,
  mode: CatalogMode = 'passthrough',
): Promise<ResolveResult> {
  const seenAt = new Date(sighting.seenAt);

  // 1. Unknown token, resolve window closed, or seenAt outside the token's slot (± tolerance).
  const [tok] = await db
    .select()
    .from(beaconTokens)
    .where(eq(beaconTokens.token, sighting.token))
    .limit(1);
  if (
    !tok ||
    now.getTime() > tok.validTo.getTime() + WINDOW_MS ||
    seenAt.getTime() < tok.validFrom.getTime() - TOLERANCE_MS ||
    seenAt.getTime() > tok.validTo.getTime() + TOLERANCE_MS
  ) {
    return { status: 'expired' };
  }
  const observed = tok.deviceId;

  // 2. Own token, or a block in either direction.
  if (observed === observer || (await isBlockedEitherWay(db, observer, observed))) {
    return { status: 'none' };
  }

  // 3. Already answered for this observer and token.
  const tokenKey = dedupeKey(keys.dedupeKey, 'token', observer, sighting.token);
  const [seen] = await db
    .select({ one: sql<number>`1` })
    .from(dedupeKeys)
    .where(eq(dedupeKeys.key, tokenKey))
    .limit(1);
  if (seen) return { status: 'duplicate' };
  const tokenKeyExpires = addMs(tok.validTo, WINDOW_MS);
  const recordFinal = async (): Promise<boolean> => {
    const inserted = await db
      .insert(dedupeKeys)
      .values({ key: tokenKey, expiresAt: tokenKeyExpires })
      .onConflictDoNothing()
      .returning({ key: dedupeKeys.key });
    return inserted.length === 1;
  };

  // 4. A play of the observed device covering seenAt, with tolerance. Newest start wins.
  const effectiveEnd = sql`coalesce(${plays.endedAt}, ${plays.refreshedAt} + make_interval(secs => ${PLAY_TIMEOUT_MS / 1000}))`;
  const [play] = await db
    .select({
      matchStatus: plays.matchStatus,
      rawTitle: plays.rawTitle,
      rawArtist: plays.rawArtist,
      rawAlbum: plays.rawAlbum,
      catTitle: catalogTracks.title,
      catArtist: catalogTracks.artist,
      catAlbum: catalogTracks.album,
      catArtwork: catalogTracks.artworkUrl,
    })
    .from(plays)
    .leftJoin(catalogTracks, eq(plays.catalogTrackId, catalogTracks.id))
    .where(
      and(
        eq(plays.deviceId, observed),
        lte(plays.startedAt, addMs(seenAt, TOLERANCE_MS)),
        gte(effectiveEnd, addMs(seenAt, -TOLERANCE_MS)),
      ),
    )
    .orderBy(desc(plays.startedAt))
    .limit(1);
  if (!play) {
    return (await recordFinal()) ? { status: 'none' } : { status: 'duplicate' };
  }

  // 5. Catalogue lookup still running.
  if (play.matchStatus === 'pending') return { status: 'pending' };

  // 6. Not in the catalogue. In musicbrainz mode a play published in passthrough mode (before a
  // mode change) counts as not in the catalogue: only catalogue text is ever shown.
  if (
    play.matchStatus === 'unmatched' ||
    (mode === 'musicbrainz' && play.matchStatus !== 'matched')
  ) {
    return (await recordFinal()) ? { status: 'none' } : { status: 'duplicate' };
  }

  // 7. ok. Production text comes from the catalogue; passthrough uses the cleaned client text.
  const track =
    play.matchStatus === 'matched'
      ? {
          title: play.catTitle ?? '',
          artist: play.catArtist ?? '',
          ...(play.catAlbum ? { album: play.catAlbum } : {}),
          ...(play.catArtwork ? { artworkUrl: play.catArtwork } : {}),
        }
      : {
          title: play.rawTitle,
          artist: play.rawArtist,
          ...(play.rawAlbum ? { album: play.rawAlbum } : {}),
        };
  if (!track.title || !track.artist) return { status: 'none' };
  if (!(await recordFinal())) return { status: 'duplicate' };

  // Reach: at most once per observer, per observed device, per day.
  const day = utcDay(seenAt);
  const pairKey = dedupeKey(keys.dedupeKey, 'reach', observer, observed, day);
  const firstToday = await db
    .insert(dedupeKeys)
    .values({ key: pairKey, expiresAt: addMs(now, RETENTION.dedupePairHours * 3_600_000) })
    .onConflictDoNothing()
    .returning({ key: dedupeKeys.key });
  if (firstToday.length === 1) {
    await db
      .insert(reachDaily)
      .values({ deviceId: observed, day, count: 1 })
      .onConflictDoUpdate({
        target: [reachDaily.deviceId, reachDaily.day],
        set: { count: sql`${reachDaily.count} + 1` },
      });
  }

  const encounterRef = sealEncounterRef(keys.encounterRefKey, {
    observed,
    observer,
    track: { title: track.title, artist: track.artist },
    exp: Math.floor(now.getTime() / 1000) + ENCOUNTER_REF_TTL_SECONDS,
  });
  return { status: 'ok', encounterRef, track };
}
