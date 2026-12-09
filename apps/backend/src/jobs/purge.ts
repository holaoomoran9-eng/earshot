import { and, isNotNull, lt, or } from 'drizzle-orm';
import { PLAY_TIMEOUT_MS, RETENTION } from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import {
  beaconTokens,
  dedupeKeys,
  devices,
  plays,
  reachDaily,
  reactions,
  reports,
} from '../db/schema.ts';
import { addMs, utcDay } from '../services/time.ts';

const DAY_MS = 86_400_000;

/**
 * Enforces every "Deleted" rule of SPEC §8. Takes the time as a parameter so tests can move it.
 * Blocks go with either device (cascade); catalogue rows are never deleted.
 */
export async function purge(db: Db, now: Date): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const n = (r: { rowCount: number | null }) => r.rowCount ?? 0;

  counts.devices = n(
    await db
      .delete(devices)
      .where(lt(devices.lastSeenAt, addMs(now, -RETENTION.deviceInactiveDays * DAY_MS))),
  );
  counts.beaconTokens = n(
    await db
      .delete(beaconTokens)
      .where(lt(beaconTokens.validTo, addMs(now, -RETENTION.tokenAfterValidToSeconds * 1000))),
  );
  const playCutoff = addMs(now, -RETENTION.playAfterEndSeconds * 1000);
  counts.plays = n(
    await db.delete(plays).where(
      or(
        and(isNotNull(plays.endedAt), lt(plays.endedAt, playCutoff)),
        // An open play that timed out ended PLAY_TIMEOUT after its last refresh.
        lt(plays.refreshedAt, addMs(playCutoff, -PLAY_TIMEOUT_MS)),
      ),
    ),
  );
  counts.reactions = n(
    await db
      .delete(reactions)
      .where(lt(reactions.createdAt, addMs(now, -RETENTION.reactionsDays * DAY_MS))),
  );
  counts.reports = n(
    await db
      .delete(reports)
      .where(lt(reports.createdAt, addMs(now, -RETENTION.reportsDays * DAY_MS))),
  );
  counts.reachDaily = n(
    await db
      .delete(reachDaily)
      .where(lt(reachDaily.day, utcDay(addMs(now, -RETENTION.reachDailyDays * DAY_MS)))),
  );
  counts.dedupeKeys = n(await db.delete(dedupeKeys).where(lt(dedupeKeys.expiresAt, now)));
  return counts;
}
