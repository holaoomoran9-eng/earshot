import * as SQLite from 'expo-sqlite';

let db: Promise<SQLite.SQLiteDatabase> | null = null;

/** The app's one SQLite database and its tables (SPEC §8 "On the phone"). */
export function openDb(): Promise<SQLite.SQLiteDatabase> {
  db ??= (async () => {
    const d = await SQLite.openDatabaseAsync('earshot.db');
    await d.execAsync(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS encounters (
        encounter_ref TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        artwork_url TEXT,
        seen_at INTEGER NOT NULL,
        reaction_sent TEXT,
        hidden INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS encounters_seen_at ON encounters (seen_at);
      CREATE TABLE IF NOT EXISTS inbox (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        at INTEGER NOT NULL,
        read INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS inbox_at ON inbox (at);
    `);
    return d;
  })();
  return db;
}
