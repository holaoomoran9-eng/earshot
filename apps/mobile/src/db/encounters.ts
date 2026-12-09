import type { ReactionKind, Track } from '@earshot/protocol';
import { openDb } from './db';

/** One resolved encounter, kept on the phone only (SPEC §8 `encounters`). */
export interface Encounter {
  encounterRef: string;
  track: Track;
  /** Server time, ms. */
  seenAt: number;
  reactionSent: ReactionKind | null;
  hidden: boolean;
}

export interface EncounterStore {
  add(e: { encounterRef: string; track: Track; seenAt: number }): Promise<void>;
  /** Visible encounters, newest first. */
  list(limit?: number): Promise<Encounter[]>;
  /** Deletes encounters seen before `before` (ms). Returns how many. */
  deleteBefore(before: number): Promise<number>;
  clear(): Promise<void>;
}

interface Row {
  encounter_ref: string;
  title: string;
  artist: string;
  album: string | null;
  artwork_url: string | null;
  seen_at: number;
  reaction_sent: string | null;
  hidden: number;
}

const fromRow = (r: Row): Encounter => ({
  encounterRef: r.encounter_ref,
  track: {
    title: r.title,
    artist: r.artist,
    ...(r.album ? { album: r.album } : {}),
    ...(r.artwork_url ? { artworkUrl: r.artwork_url } : {}),
  },
  seenAt: r.seen_at,
  reactionSent: (r.reaction_sent as ReactionKind | null) ?? null,
  hidden: r.hidden === 1,
});

export const encounters: EncounterStore = {
  async add(e) {
    await (
      await openDb()
    ).runAsync(
      `INSERT OR IGNORE INTO encounters (encounter_ref, title, artist, album, artwork_url, seen_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      e.encounterRef,
      e.track.title,
      e.track.artist,
      e.track.album ?? null,
      e.track.artworkUrl ?? null,
      e.seenAt,
    );
  },
  async list(limit = 200) {
    const rows = await (
      await openDb()
    ).getAllAsync<Row>(
      'SELECT * FROM encounters WHERE hidden = 0 ORDER BY seen_at DESC LIMIT ?',
      limit,
    );
    return rows.map(fromRow);
  },
  async deleteBefore(before) {
    const res = await (await openDb()).runAsync('DELETE FROM encounters WHERE seen_at < ?', before);
    return res.changes;
  },
  async clear() {
    await (await openDb()).runAsync('DELETE FROM encounters');
  },
};
