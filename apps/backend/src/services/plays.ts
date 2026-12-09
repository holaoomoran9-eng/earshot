import { and, desc, eq, isNull } from 'drizzle-orm';
import { PLAY_START_BACKDATE_MS, PLAY_TIMEOUT_MS } from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import { plays } from '../db/schema.ts';
import type { Catalog } from './catalog.ts';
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

  if (open && open.normKey === key) {
    await db.update(plays).set({ refreshedAt: now }).where(eq(plays.id, open.id));
    return { status: shareStatus(open.matchStatus) };
  }
  if (open) await db.update(plays).set({ endedAt: now }).where(eq(plays.id, open.id));

  const decision = await catalog.classify(key);
  await db.insert(plays).values({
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
  });
  return decision.reason
    ? { status: shareStatus(decision.matchStatus), reason: decision.reason }
    : { status: shareStatus(decision.matchStatus) };
}

/** DELETE /v1/now-playing. */
export async function endPlay(db: Db, deviceId: string, now: Date): Promise<void> {
  const open = await openPlay(db, deviceId, now);
  if (open) await db.update(plays).set({ endedAt: now }).where(eq(plays.id, open.id));
}
