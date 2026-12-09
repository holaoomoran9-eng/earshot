// Server tables (SPEC §8). All times are written from the injected Clock, never from now() in SQL,
// so tests can move time. Deleting a device cascades to everything that belongs to it, in one
// statement; reports keep their text with both device columns set to null.
import { sql } from 'drizzle-orm';
import {
  customType,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const devices = pgTable('devices', {
  // Random v4: carries no creation time.
  id: uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  secretHash: bytea('secret_hash').notNull().unique(),
  platform: text('platform', { enum: ['android', 'ios'] }).notNull(),
  appVersion: text('app_version').notNull(),
  createdAt: ts('created_at').notNull(),
  lastSeenAt: ts('last_seen_at').notNull(),
});

export const beaconTokens = pgTable(
  'beacon_tokens',
  {
    token: text('token').primaryKey(),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    validFrom: ts('valid_from').notNull(),
    validTo: ts('valid_to').notNull(),
  },
  (t) => [
    // One token per device per slot: repeating POST /v1/tokens returns the same token.
    uniqueIndex('beacon_tokens_device_slot').on(t.deviceId, t.validFrom),
    index('beacon_tokens_valid_to').on(t.validTo),
  ],
);

export const catalogTracks = pgTable('catalog_tracks', {
  id: uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  normKey: text('norm_key').notNull().unique(),
  status: text('status', { enum: ['matched', 'unmatched'] }).notNull(),
  title: text('title'),
  artist: text('artist'),
  album: text('album'),
  recordingId: text('recording_id'),
  releaseId: text('release_id'),
  artworkUrl: text('artwork_url'),
  checkedAt: ts('checked_at').notNull(),
  // When an unmatched row may be looked up again: 30 days after a clean miss, 24 hours after
  // three failed attempts (SPEC §7 rule 7). Null on matched rows, which are never rechecked.
  recheckAt: ts('recheck_at'),
});

export const plays = pgTable(
  'plays',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    rawTitle: text('raw_title').notNull(),
    rawArtist: text('raw_artist').notNull(),
    rawAlbum: text('raw_album'),
    durationMs: integer('duration_ms'),
    normKey: text('norm_key').notNull(),
    catalogTrackId: uuid('catalog_track_id').references(() => catalogTracks.id, {
      onDelete: 'set null',
    }),
    matchStatus: text('match_status', {
      enum: ['pending', 'matched', 'unmatched', 'passthrough'],
    }).notNull(),
    startedAt: ts('started_at').notNull(),
    refreshedAt: ts('refreshed_at').notNull(),
    endedAt: ts('ended_at'),
  },
  (t) => [index('plays_device_started').on(t.deviceId, t.startedAt)],
);

export const reactions = pgTable(
  'reactions',
  {
    // uuidv7: time-ordered, used as the inbox cursor. No sender column, by design.
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    targetDeviceId: uuid('target_device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['love', 'fire', 'same', 'new', 'wave'] }).notNull(),
    trackTitle: text('track_title').notNull(),
    trackArtist: text('track_artist').notNull(),
    refHash: bytea('ref_hash').notNull().unique(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [index('reactions_target_id').on(t.targetDeviceId, t.id)],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerDeviceId: uuid('blocker_device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    blockedDeviceId: uuid('blocked_device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerDeviceId, t.blockedDeviceId] }),
    index('blocks_blocked').on(t.blockedDeviceId),
  ],
);

export const reports = pgTable('reports', {
  id: uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  reporterDeviceId: uuid('reporter_device_id').references(() => devices.id, {
    onDelete: 'set null',
  }),
  reportedDeviceId: uuid('reported_device_id').references(() => devices.id, {
    onDelete: 'set null',
  }),
  trackTitle: text('track_title').notNull(),
  trackArtist: text('track_artist').notNull(),
  reason: text('reason', { enum: ['offensive', 'not_music', 'other'] }).notNull(),
  createdAt: ts('created_at').notNull(),
});

export const reachDaily = pgTable(
  'reach_daily',
  {
    deviceId: uuid('device_id')
      .notNull()
      .references(() => devices.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.day] })],
);

export const dedupeKeys = pgTable(
  'dedupe_keys',
  {
    key: bytea('key').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
  },
  (t) => [index('dedupe_keys_expires').on(t.expiresAt)],
);
