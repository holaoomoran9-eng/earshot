import type { KeyValueStore } from '../sharing/ports';
import { openDb } from './db';

/** The `settings` table of SPEC §8 as a JSON key-value store. */
export const sqliteStore: KeyValueStore & { clear(): Promise<void> } = {
  /** Delete my data: every setting, the inbox cursor and the sharing state. */
  async clear() {
    await (await openDb()).runAsync('DELETE FROM settings');
  },
  async get<T>(key: string) {
    const row = await (
      await openDb()
    ).getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
    return row ? (JSON.parse(row.value) as T) : null;
  },
  async set<T>(key: string, value: T) {
    await (
      await openDb()
    ).runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      JSON.stringify(value),
    );
  },
  async delete(key: string) {
    await (await openDb()).runAsync('DELETE FROM settings WHERE key = ?', key);
  },
};
