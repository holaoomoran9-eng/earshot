/**
 * Every protocol constant from docs/SPEC.md, defined once.
 * The app, the backend and (via TypeScript) the native modules import them from here.
 */

// --- BLE identifiers (SPEC §5). Generated once in M0. Never change. ---
export const EARSHOT_SERVICE_UUID = '8c0ac845-8bb0-42b8-bb79-6987e885eba6';
export const EARSHOT_TOKEN_CHAR_UUID = '5ad0c6f7-0fc1-4846-85aa-d5eb58c085d7';
export const EARSHOT_HELLO_CHAR_UUID = '92a8fa01-30ef-4834-82a0-10b5e2572a44';

// --- Payload (SPEC §5) ---
export const PROTOCOL_VERSION = 0x01;
export const TOKEN_BYTES = 10;
export const TOKEN_HEX_LENGTH = TOKEN_BYTES * 2;
export const PAYLOAD_BYTES = 1 + TOKEN_BYTES;
/** Legacy BLE advertising and scan-response PDUs carry at most 31 bytes each. */
export const LEGACY_ADV_MAX_BYTES = 31;

// --- Scanning and connections (SPEC §5) ---
export const MIN_RSSI = -90;
export const CONNECT_TIMEOUT_MS = 8_000;
export const MAX_CONNECT_ATTEMPTS_PER_MINUTE = 6;
export const CONNECT_RETRIES = 1;
/** Restart a long-running Android scan before the ~30 min downgrade. */
export const SCAN_RESTART_MS = 25 * 60_000;
export const MAX_SCAN_STARTS_PER_30S = 5;

// --- Token lifecycle (SPEC §5) ---
export const SLOT_SECONDS = 900;
export const TOKENS_PER_REQUEST = 96;
export const REFILL_BELOW = 48;
export const RESOLVE_WINDOW_SECONDS = 2 * 60 * 60;
export const CLOCK_TOLERANCE_SECONDS = 60;

// --- Advertising (SPEC §5) ---
export const ADVERTISE_GRACE_AFTER_PAUSE_MS = 60_000;

// --- Now playing (SPEC §6) ---
export const PUBLISH_AFTER_MS = 10_000;
export const PAUSE_GRACE_MS = 60_000;
export const MIN_TRACK_DURATION_MS = 30_000;
export const MAX_TRACK_DURATION_MS = 1_200_000;
export const PUBLISH_RETRY_BACKOFF_MS = [2_000, 4_000, 8_000] as const;
export const PUBLISH_RETRY_STEADY_MS = 30_000;
/**
 * Android music players Earshot may read (SPEC §6). Verify each package against Google Play
 * before release. Never add browsers, the main YouTube app, video, podcast or audiobook apps.
 * `apps/mobile/plugins/withEarshotAndroidManifest.js` lists the same packages in `<queries>`;
 * a test keeps the two in step.
 */
export const ANDROID_MUSIC_APPS = [
  { package: 'com.spotify.music', label: 'Spotify' },
  { package: 'com.google.android.apps.youtube.music', label: 'YouTube Music' },
  { package: 'com.apple.android.music', label: 'Apple Music' },
  { package: 'deezer.android.app', label: 'Deezer' },
  { package: 'com.aspiro.tidal', label: 'Tidal' },
  { package: 'com.amazon.mp3', label: 'Amazon Music' },
  { package: 'com.soundcloud.android', label: 'SoundCloud' },
  { package: 'com.qobuz.music', label: 'Qobuz' },
] as const;

// --- Plays (SPEC §7) ---
export const PLAY_REFRESH_MS = 10 * 60_000;
export const PLAY_TIMEOUT_MS = 12 * 60_000;
export const PLAY_START_BACKDATE_MS = PUBLISH_AFTER_MS;
export const TRACK_TEXT_MAX = 200;

// --- Resolve loop (SPEC §5, §9) ---
export const RESOLVE_INTERVAL_MS = 30_000;
export const MAX_SIGHTINGS_PER_RESOLVE = 20;
export const PENDING_MAX_RETRIES = 3;
export const TICK_NETWORK_BUDGET_MS = 8_000;
export const INBOX_POLL_INTERVAL_MS = 5 * 60_000;
export const INBOX_PAGE_SIZE = 50;

// --- Encounter references and reactions (SPEC §7) ---
export const ENCOUNTER_REF_TTL_SECONDS = 24 * 60 * 60;
export const REACTION_KINDS = ['love', 'fire', 'same', 'new', 'wave'] as const;
export const REPORT_REASONS = ['offensive', 'not_music', 'other'] as const;
export const PLATFORMS = ['android', 'ios'] as const;

// --- Sharing sessions (SPEC §3) ---
/** Auto-off choices in hours; null = until turned off. */
export const SHARING_DURATIONS_HOURS = [1, 3, 8, null] as const;
export const DEFAULT_SHARING_HOURS = 3;
/** Self-declared minimum age in onboarding (SPEC §16 default). */
export const MINIMUM_AGE = 16;
export const REACTION_NOTIFICATION_MIN_INTERVAL_MS = 10 * 60_000;

// --- Retention (SPEC §8) ---
export const RETENTION = {
  deviceInactiveDays: 180,
  tokenAfterValidToSeconds: RESOLVE_WINDOW_SECONDS,
  playAfterEndSeconds: 2 * 60 * 60,
  catalogUnmatchedRecheckDays: 30,
  reactionsDays: 30,
  reportsDays: 90,
  reachDailyDays: 30,
  dedupePairHours: 48,
  sightingQueueSeconds: RESOLVE_WINDOW_SECONDS,
  inboxLocalDays: 30,
} as const;
export const HISTORY_DAYS_CHOICES = [7, 30, 90] as const;
export const DEFAULT_HISTORY_DAYS = 30;
export const PURGE_INTERVAL_MS = 5 * 60_000;

// --- Catalogue (SPEC §7) ---
export const CATALOG_QUEUE_MAX = 10_000;
export const CATALOG_MIN_INTERVAL_MS = 1_000;
export const CATALOG_MIN_SCORE = 90;
export const CATALOG_MAX_ATTEMPTS = 3;
export const CATALOG_FAILED_RETRY_HOURS = 24;

// --- Rate limits (SPEC §7) ---
const HOUR = 60 * 60;
const DAY = 24 * HOUR;
export const RATE_LIMITS = {
  registerPerIp: { limit: 10, windowSeconds: HOUR },
  tokens: { limit: 30, windowSeconds: HOUR },
  nowPlaying: { limit: 240, windowSeconds: HOUR },
  resolveCalls: { limit: 120, windowSeconds: HOUR },
  resolveSightings: { limit: 600, windowSeconds: HOUR },
  reactions: { limit: 60, windowSeconds: HOUR },
  inbox: { limit: 60, windowSeconds: HOUR },
  blocks: { limit: 100, windowSeconds: DAY },
  reports: { limit: 20, windowSeconds: DAY },
} as const;

// --- Device secret (SPEC §7) ---
export const DEVICE_SECRET_BYTES = 32;
