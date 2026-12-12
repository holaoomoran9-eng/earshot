import type { Encounter } from '../db/encounters';
import { startOfDay } from './radio/Dial';

/** Rows shown before the list folds into a "+ N more" line (design: screens/tape.html). */
export const TAPE_ROWS_FOLDED = 4;

export type Side = 'A' | 'B';

export interface TapeRow {
  encounterRef: string;
  /** A1, A2 … before noon; B1, B2 … from noon. */
  index: string;
  side: Side;
  title: string;
  artist: string;
  seenAt: number;
}

export interface Tape {
  /** Today's visible catches, in the order they were crossed (oldest first). */
  rows: TapeRow[];
  /** The side being recorded now: A before noon, B from noon. */
  side: Side;
  /** Minutes from the first to the last catch on this side; 0 with fewer than two. */
  minutes: number;
  /** Rows on the current side. */
  songsOnSide: number;
  /** True before noon: side B has not started. */
  beforeNoon: boolean;
}

const noonOf = (now: number) => startOfDay(now) + 12 * 3_600_000;

/**
 * Today's tape: a view of the local encounters for the current day (design `screens.json`,
 * "tape"). Side A is before noon, side B after. Hidden catches are left out. Nothing is sent.
 */
export function buildTape(encounters: readonly Encounter[], now: number): Tape {
  const from = startOfDay(now);
  const noon = noonOf(now);
  const today = encounters
    .filter((e) => !e.hidden && e.seenAt >= from && e.seenAt <= now)
    .sort((a, b) => a.seenAt - b.seenAt);
  const count = { A: 0, B: 0 };
  const rows = today.map((e): TapeRow => {
    const side: Side = e.seenAt < noon ? 'A' : 'B';
    count[side] += 1;
    return {
      encounterRef: e.encounterRef,
      index: `${side}${count[side]}`,
      side,
      title: e.track.title,
      artist: e.track.artist,
      seenAt: e.seenAt,
    };
  });
  const side: Side = now < noon ? 'A' : 'B';
  const onSide = rows.filter((r) => r.side === side);
  const minutes =
    onSide.length < 2
      ? 0
      : Math.round((onSide[onSide.length - 1]!.seenAt - onSide[0]!.seenAt) / 60_000);
  return { rows, side, minutes, songsOnSide: onSide.length, beforeNoon: now < noon };
}

/** What the folded list hides, for the "+ N more" line. */
export function foldedRest(tape: Tape, shown: number): { a: number; b: number } {
  const rest = tape.rows.slice(shown);
  return {
    a: rest.filter((r) => r.side === 'A').length,
    b: rest.filter((r) => r.side === 'B').length,
  };
}
