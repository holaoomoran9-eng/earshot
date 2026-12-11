import type { EncounterStore } from '../db/encounters';
import type { InboxStore } from '../db/inbox';

const DAY = 86_400_000;
export const INBOX_KEEP_DAYS = 30;

/**
 * Local retention (SPEC §8 "On the phone"): encounters after the user's history length, inbox
 * after 30 days. Runs at start-up and on each tick; the clock is passed in.
 */
export async function purgeLocalHistory(
  d: { encounters: EncounterStore; inbox: InboxStore },
  now: number,
  historyDays: number,
): Promise<{ encounters: number; inbox: number }> {
  return {
    encounters: await d.encounters.deleteBefore(now - historyDays * DAY),
    inbox: await d.inbox.deleteBefore(now - INBOX_KEEP_DAYS * DAY),
  };
}
