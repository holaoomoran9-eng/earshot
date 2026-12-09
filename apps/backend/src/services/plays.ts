import { and, desc, eq, isNull } from 'drizzle-orm';
import { PLAY_START_BACKDATE_MS, PLAY_TIMEOUT_MS } from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import { plays } from '../db/schema.ts';
import type { Catalog, CatalogDecision, CatalogRequest } from './catalog.ts';
import { shareStatus } from './catalog.ts';
import { normKey } from './normalize.ts';
import { addMs } from './time.ts';

export interface PlayInput {
  title: string;
  artist: string;
  album?: string | undefined;
  durationMs?: number | undefined;
}

/** The device's open play, closing it first if it timed out (PLAY_TIMEOUT after its last refresh). */
async function openPlay(db: Db, deviceId: string, now: Date) {
  const [open] = await db
    .select()
    .from(plays)
    .where(and(eq(plays.deviceId, deviceId), isNull(plays.endedAt)))
    .orderBy(desc(plays.startedAt))
    .limit(1);
  if (!open) return null;
  const timeoutAt = addMs(open.refreshedAt, PLAY_TIMEOUT_MS);
  if (timeoutAt.getTime() < now.getTime()) {
    await db.update(plays).set({ endedAt: timeoutAt }).where(eq(plays.id, open.id));
    return null;
  }
  return open;
}

/** PUT /v1/now-playing (SPEC §7, Plays). */
export async function putPlay(
  db: Db,
  catalog: Catalog,
  deviceId: string,
  input: PlayInput,
  now: Date,
) {
  const key = normKey(input.artist, input.title);
  const open = await openPlay(db, deviceId, now);

  const request = { normKey: key, artist: input.artist, title: input.title };

  if (open && open.normKey === key) {
    if (open.matchStatus === 'matched' || open.matchStatus === 'passthrough') {
      await db.update(plays).set({ refreshedAt: now }).where(eq(plays.id, open.id));
      return { status: shareStatus(open.matchStatus) };
    }
    // Pending or not shared: ask again, so a lookup lost to a restart or a full queue resumes,
    // and the reason is reported on every refresh.
    const decision = await catalog.classify(request);
    await db
      .update(plays)
      .set({
        refreshedAt: now,
        matchStatus: decision.matchStatus,
        catalogTrackId: decision.catalogTrackId,
      })
      .where(eq(plays.id, open.id));
    return withReason(await settleIfDone(db, catalog, request, open.id, decision));
  }
  if (open) await db.update(plays).set({ endedAt: now }).where(eq(plays.id, open.id));

  const decision = await catalog.classify(request);
  const [inserted] = await db
    .insert(plays)
    .values({
      deviceId,
      rawTitle: input.title,
      rawArtist: input.artist,
      rawAlbum: input.album ?? null,
      durationMs: input.durationMs ?? null,
      normKey: key,
      catalogTrackId: decision.catalogTrackId,
      matchStatus: decision.matchStatus,
      startedAt: addMs(now, -PLAY_START_BACKDATE_MS),
      refreshedAt: now,
    })
    .returning({ id: plays.id });
  return withReason(await settleIfDone(db, catalog, request, inserted!.id, decision));
}

/**
 * The worker settles the plays waiting on a key when its lookup ends. A play written as pending
 * just after that would wait for its next refresh, so a pending play is checked once more.
 */
async function settleIfDone(
  db: Db,
  catalog: Catalog,
  request: CatalogRequest,
  playId: string,
  decision: CatalogDecision,
): Promise<CatalogDecision> {
  if (decision.matchStatus !== 'pending') return decision;
  const again = await catalog.classify(request);
  if (again.matchStatus === 'pending') return decision;
  await db
    .update(plays)
    .set({ matchStatus: again.matchStatus, catalogTrackId: again.catalogTrackId })
    .where(and(eq(plays.id, playId), eq(plays.matchStatus, 'pending')));
  return again;
}

function withReason(decision: CatalogDecision) {
  return decision.reason
    ? { status: shareStatus(decision.matchStatus), reason: decision.reason }
    : { status: shareStatus(decision.matchStatus) };
}

/** DELETE /v1/now-playing. */
export async function endPlay(db: Db, deviceId: string, now: Date): Promise<void> {
  const open = await openPlay(db, deviceId, now);
  if (open) await db.update(plays).set({ endedAt: now }).where(eq(plays.id, open.id));
}
