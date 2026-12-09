import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { TOKENS_PER_REQUEST } from '@earshot/protocol';
import type { Db } from '../db/client.ts';
import { beaconTokens } from '../db/schema.ts';
import { newBeaconToken } from './crypto.ts';
import { SLOT_MS, addMs, slotStart } from './time.ts';

export interface IssuedToken {
  token: string;
  validFrom: Date;
  validTo: Date;
}

/**
 * Tokens for the current slot and the next 95 (SPEC §5). Repeating the call returns the same
 * token for a slot already issued; the unique (device, valid_from) index makes it idempotent.
 */
export async function issueTokens(db: Db, deviceId: string, now: Date): Promise<IssuedToken[]> {
  const first = slotStart(now);
  const last = addMs(first, (TOKENS_PER_REQUEST - 1) * SLOT_MS);
  const load = () =>
    db
      .select({
        token: beaconTokens.token,
        validFrom: beaconTokens.validFrom,
        validTo: beaconTokens.validTo,
      })
      .from(beaconTokens)
      .where(
        and(
          eq(beaconTokens.deviceId, deviceId),
          gte(beaconTokens.validFrom, first),
          lte(beaconTokens.validFrom, last),
        ),
      )
      .orderBy(asc(beaconTokens.validFrom));

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await load();
    if (existing.length === TOKENS_PER_REQUEST) return existing;
    const have = new Set(existing.map((t) => t.validFrom.getTime()));
    const missing = [];
    for (let i = 0; i < TOKENS_PER_REQUEST; i++) {
      const validFrom = addMs(first, i * SLOT_MS);
      if (!have.has(validFrom.getTime())) {
        missing.push({
          token: newBeaconToken(),
          deviceId,
          validFrom,
          validTo: addMs(validFrom, SLOT_MS),
        });
      }
    }
    // A concurrent call or (astronomically unlikely) token collision is absorbed and retried.
    await db.insert(beaconTokens).values(missing).onConflictDoNothing();
  }
  const final = await load();
  if (final.length !== TOKENS_PER_REQUEST) throw new Error('could not issue tokens');
  return final;
}
