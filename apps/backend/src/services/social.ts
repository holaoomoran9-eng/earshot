import { and, asc, eq, gt } from 'drizzle-orm';
import { INBOX_PAGE_SIZE } from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import { blocks, devices, reachDaily, reactions, reports } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { type EncounterRefPayload, openEncounterRef, sha256 } from './crypto.ts';
import { isBlockedEitherWay } from './resolve.ts';
import { utcDay } from './time.ts';

/** Opens a reference and checks it belongs to the caller and has not expired (SPEC §7). */
export function verifyRef(
  key: Buffer,
  ref: string,
  caller: string,
  now: Date,
): EncounterRefPayload {
  const p = openEncounterRef(key, ref);
  if (!p || p.observer !== caller || p.exp * 1000 < now.getTime()) {
    throw new ApiError('invalid_request', 'Invalid encounter reference');
  }
  return p;
}

async function deviceExists(db: Db, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(eq(devices.id, id))
    .limit(1);
  return row !== undefined;
}

/** POST /v1/reactions. Silent no-op when blocked either way or the target is gone. */
export async function react(
  db: Db,
  ref: EncounterRefPayload,
  rawRef: string,
  kind: 'love' | 'fire' | 'same' | 'new' | 'wave',
  now: Date,
): Promise<void> {
  if (await isBlockedEitherWay(db, ref.observer, ref.observed)) return;
  if (!(await deviceExists(db, ref.observed))) return;
  await db
    .insert(reactions)
    .values({
      targetDeviceId: ref.observed,
      kind,
      trackTitle: ref.track.title,
      trackArtist: ref.track.artist,
      refHash: sha256(rawRef),
      createdAt: now,
    })
    .onConflictDoNothing({ target: reactions.refHash });
}

/** GET /v1/inbox. Reactions carry no sender. */
export async function inbox(db: Db, deviceId: string, cursor: string | undefined, now: Date) {
  const rows = await db
    .select({
      id: reactions.id,
      kind: reactions.kind,
      title: reactions.trackTitle,
      artist: reactions.trackArtist,
      at: reactions.createdAt,
    })
    .from(reactions)
    .where(
      cursor
        ? and(eq(reactions.targetDeviceId, deviceId), gt(reactions.id, cursor))
        : eq(reactions.targetDeviceId, deviceId),
    )
    .orderBy(asc(reactions.id))
    .limit(INBOX_PAGE_SIZE);
  const [reach] = await db
    .select({ count: reachDaily.count })
    .from(reachDaily)
    .where(and(eq(reachDaily.deviceId, deviceId), eq(reachDaily.day, utcDay(now))));
  return {
    reactions: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      track: { title: r.title, artist: r.artist },
      at: r.at.toISOString(),
    })),
    reachedToday: reach?.count ?? 0,
    cursor: rows.at(-1)?.id ?? cursor ?? null,
  };
}

/** POST /v1/blocks. Never revealed to the blocked device. */
export async function block(db: Db, ref: EncounterRefPayload, now: Date): Promise<void> {
  if (!(await deviceExists(db, ref.observed))) return;
  await db
    .insert(blocks)
    .values({ blockerDeviceId: ref.observer, blockedDeviceId: ref.observed, createdAt: now })
    .onConflictDoNothing();
}

/** POST /v1/reports. */
export async function report(
  db: Db,
  ref: EncounterRefPayload,
  reason: 'offensive' | 'not_music' | 'other',
  now: Date,
): Promise<void> {
  const reported = (await deviceExists(db, ref.observed)) ? ref.observed : null;
  await db.insert(reports).values({
    reporterDeviceId: ref.observer,
    reportedDeviceId: reported,
    trackTitle: ref.track.title,
    trackArtist: ref.track.artist,
    reason,
    createdAt: now,
  });
}
