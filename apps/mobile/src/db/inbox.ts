import type { InboxReaction, ReactionKind } from '@earshot/protocol';
import { openDb } from './db';

/** A reaction received, kept on the phone (SPEC §8 `inbox`, 30 days). */
export interface InboxItem {
  id: string;
  kind: ReactionKind;
  title: string;
  artist: string;
  /** ms */
  at: number;
  read: boolean;
}

export interface InboxStore {
  add(reactions: InboxReaction[]): Promise<void>;
  /** Newest first. */
  list(limit?: number): Promise<InboxItem[]>;
  markAllRead(): Promise<void>;
  deleteBefore(before: number): Promise<number>;
  clear(): Promise<void>;
}

interface Row {
  id: string;
  kind: string;
  title: string;
  artist: string;
  at: number;
  read: number;
}

export const inbox: InboxStore = {
  async add(reactions) {
    const db = await openDb();
    for (const r of reactions)
      await db.runAsync(
        'INSERT OR IGNORE INTO inbox (id, kind, title, artist, at) VALUES (?, ?, ?, ?, ?)',
        r.id,
        r.kind,
        r.track.title,
        r.track.artist,
        Date.parse(r.at),
      );
  },
  async list(limit = 100) {
    const rows = await (
      await openDb()
    ).getAllAsync<Row>('SELECT * FROM inbox ORDER BY at DESC LIMIT ?', limit);
    return rows.map((r) => ({ ...r, kind: r.kind as ReactionKind, read: r.read === 1 }));
  },
  async markAllRead() {
    await (await openDb()).runAsync('UPDATE inbox SET read = 1 WHERE read = 0');
  },
  async deleteBefore(before) {
    return (await (await openDb()).runAsync('DELETE FROM inbox WHERE at < ?', before)).changes;
  },
  async clear() {
    await (await openDb()).runAsync('DELETE FROM inbox');
  },
};
