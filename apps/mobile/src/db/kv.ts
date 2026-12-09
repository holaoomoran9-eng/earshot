import * as SQLite from 'expo-sqlite';
import type { KeyValueStore } from '../sharing/ports';

let db: SQLite.SQLiteDatabase | null = null;

async function open(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync('earshot.db');
    await db.execAsync(
      'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
    );
  }
  return db;
}

/** The `settings` table of SPEC §8 as a JSON key-value store. */
export const sqliteStore: KeyValueStore = {
  async get<T>(key: string) {
    const row = await (
      await open()
    ).getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
    return row ? (JSON.parse(row.value) as T) : null;
  },
  async set<T>(key: string, value: T) {
    await (
      await open()
    ).runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      JSON.stringify(value),
    );
  },
  async delete(key: string) {
    await (await open()).runAsync('DELETE FROM settings WHERE key = ?', key);
  },
};
