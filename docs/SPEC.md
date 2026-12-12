# Earshot — build spec for Claude Code

Dec 8, 2026 · @Hicham

## 1. Summary and technical stack

Earshot shows you what people passing near you are listening to, and shows them your music, only while sharing is switched on. "Earshot" is a working name; check that it is free before launch.

Version 1 is one React Native app for iPhone and Android, plus a small backend. Phones find each other over Bluetooth Low Energy (BLE). Each phone hands out a random token that changes every 15 minutes, and the backend turns a token into a song. There is no account, no name, no location and no chat.

### Technical stack

| Layer | Choice |
| --- | --- |
| Mobile framework | React Native with Expo, built as development builds. Use the latest stable Expo SDK and the React Native version it ships. Expo Go cannot run this app because it contains custom native code. |
| App language | TypeScript in strict mode, for screens, state, API calls and the sharing logic |
| Native code | Kotlin on Android and Swift on iPhone, in two local Expo modules: `earshot-radio` (Bluetooth) and `earshot-now-playing` (current track) |
| Navigation | Expo Router |
| App state | Zustand |
| Storage on the phone | `expo-sqlite` for history and settings, `expo-secure-store` for the device secret |
| Images and notifications | `expo-image`; `expo-notifications` for local notifications only |
| Shared code | `packages/protocol` in TypeScript: constants, payload codec, Zod schemas and API types, imported by both the app and the backend |
| Backend | Current Node LTS, TypeScript, Fastify, Zod, Drizzle ORM |
| Database | PostgreSQL |
| Music catalogue | MusicBrainz API and Cover Art Archive |
| Repository | One pnpm workspace: `apps/mobile`, `apps/backend`, `packages/protocol` |
| Tests | Vitest for backend and protocol; Jest with React Native Testing Library for the app; JUnit and XCTest for the native modules |
| Continuous integration | GitHub Actions: a Linux runner for backend, TypeScript and Android; a macOS runner for the iPhone build |
| Builds and distribution | EAS Build or local Gradle and Xcode builds; TestFlight and Google Play internal testing |

### What React Native does not cover

Bluetooth in the background and reading the current track are native jobs with no shared implementation. They are written twice, in Kotlin and in Swift, inside the two native modules. Everything else is shared TypeScript.

### Two iPhone limits to accept before starting

1. On iPhone, Earshot can read Apple Music only. iOS does not let an app see what Spotify or another player is playing, and Spotify's own API is capped at 5 users until Spotify grants extended access (section 15). On Android every allowlisted player works, Spotify included.
2. Two iPhones that are both locked, or both have Earshot in the background, find each other slowly and sometimes not at all. Apple restricts Bluetooth in the background. A pair with an Android phone, or with Earshot open on one side, works better. Milestone 2 measures this before any product screen is built.

### Decisions already made

Each decision can be changed before Milestone 1 starts. After that, changing it costs rework.

| Decision | Choice for v1 | Change it if |
| --- | --- | --- |
| Platforms | iPhone and Android 12 or later, from one React Native codebase | You decide to launch on one platform first |
| Music source | Android: any player on an allowlist. iPhone: Apple Music | Spotify grants extended API access |
| Proximity | BLE broadcast, plus a short BLE connection when a broadcast cannot carry the token | You want city-wide discovery instead of passers-by |
| Identity | Anonymous install; a stranger sees a song, never a person | You want profiles or friends |
| Interaction | One-tap reactions from a fixed set, no free text | You want messaging, and accept moderation work |
| Distribution | TestFlight and Google Play internal testing first | You prefer to hand out builds directly |

Decisions that belong to the owner, such as the minimum age, the public name and the hosting, are listed in section 16 with a default each.

## 2. How to use this spec with Claude Code

This document is the single source of truth for the build. Export it as Markdown, save it as `docs/SPEC.md` in a new empty git repository, add the `CLAUDE.md` below at the root, then ask Claude Code to read the spec and start Milestone 0.

```markdown
# Earshot

Read docs/SPEC.md before any work. It is the source of truth.

- Work one milestone at a time (SPEC section 12). Record progress in docs/progress/.
- `pnpm run check` must pass before every commit.
- Never commit secrets. Never add a location permission. Never return a device id to another device.
- Bluetooth and now-playing code is native (Kotlin and Swift). Do not move it into TypeScript.
- Tasks only a human can do are in SPEC section 14. Add them to docs/HUMAN_TODO.md and continue with what you can do.
```

### Machine setup the human does once

- A Mac with Xcode. It is required to build and run the iPhone app. The backend, the TypeScript and the Android build also run on Linux or Windows.
- Git, Docker, the current Node LTS, pnpm, a JDK supported by the current Android Gradle Plugin, and the Android SDK for API 36.
- An Apple Developer Program membership, needed to install builds on iPhones and to use TestFlight.
- Test phones: two iPhones and two phones running Android 12 or later cover every pairing. With one of each, same-platform pairs cannot be tested. Simulators and emulators cannot test BLE between devices.

### Working rules for the agent

1. Build one milestone at a time, in order. A milestone is done only when every acceptance check in section 12 passes.
2. Before coding a milestone, write a short plan in `docs/progress/M<n>.md`. When it is done, record what was built, what was skipped, and how each check was verified.
3. Run the checks yourself. `pnpm run check` runs lint, type checks and all automated tests for the backend, the shared package, the app and the Android native code.
4. Never mark a check as passed without running it. If a check needs real phones, a Mac or an account, write it in `docs/HUMAN_TODO.md` with exact steps and expected result.
5. Stop and ask the human when a task is in section 14, when a decision in section 16 blocks you, or when the spec conflicts with what a platform allows. In the last case, propose the smallest change that works.
6. Use the latest stable version of each tool and library at Milestone 0, pin them in the lockfile, and do not upgrade mid-milestone.
7. Every constant in this spec (token length, timings, limits, UUIDs) is defined once, in `packages/protocol`, and imported by the app and the backend. Native modules receive UUIDs and bytes from TypeScript and define no protocol constants.
8. Native modules own only what must work while JavaScript is not running (section 9). Keep them small; put logic in TypeScript where it can be tested once.
9. Create each native module with `npx create-expo-module@latest --local`. Change native project settings through the app config and config plugins. The `android/` and `ios/` folders are generated by `expo prebuild` and are not committed or edited by hand.
10. The privacy rules in section 10 are requirements, not guidelines. Where a rule can be tested, write the test.
11. One branch per milestone, small commits, conventional commit messages. No secrets in the repository; commit `.env.example` only.

## 3. Product scope

Version 1 does four things on both platforms: it shares your current track with people nearby, shows you theirs, lets you react with one tap, and switches everything off instantly.

### What a user can do in v1

1. Turn sharing on with one tap and choose how long it stays on (1 hour, 3 hours, 8 hours, or until turned off; default 3 hours).
2. While sharing is on and music plays in a supported app, people within Bluetooth range who also have sharing on receive the current track.
3. See a feed of tracks from people who passed nearby: title, artist, album, cover art when available, and how long ago.
4. Tap a track to open it in their own music app.
5. React to a track with one of five fixed reactions. The other person sees "Someone nearby reacted to \<track>".
6. See how many people their music reached today.
7. On Android, choose which music apps Earshot may read.
8. Pause or stop sharing from the app, and on Android also from the ongoing notification. When sharing is off the phone sends and receives nothing.
9. Hide a feed item, block the person behind it, or report it.
10. Clear local history and delete all server data from inside the app.
11. Get a notification when new songs are found nearby, grouped so a crowd does not flood the phone, and turn it off in settings.

### Differences between the platforms

| Capability | Android | iPhone |
| --- | --- | --- |
| Music that can be shared | Any allowlisted player: Spotify, YouTube Music, Apple Music, Deezer and others | Apple Music only |
| Sharing while the phone is locked | Yes, kept alive by a visible ongoing notification | Best effort: iOS wakes the app for a few seconds on Bluetooth events |
| Being found while locked | By Android phones and by iPhones | By iPhones, slowly. By an Android phone only once the iPhone has found it and connected. |
| Sign that sharing is on | Ongoing notification | Inside the app only |
| Auto-off timer | Exact | Applied at the next Bluetooth event or app wake |

### Out of scope for v1

- Spotify and other non-Apple players on iPhone (section 15).
- Accounts, profiles, usernames, friends, followers.
- Chat or any free text between users.
- Maps, location, distance or direction to another person.
- Playing audio or previews inside Earshot.
- Writing to the user's streaming account (likes, playlists).
- Push notifications. Every notification is local: the app checks for reactions and nearby songs while it runs.

### Targets to measure, not promises

| Target | Value | Measured in |
| --- | --- | --- |
| Two Android phones at 5 m, both locked: time to show the other's track | Under 30 seconds | Phone matrix, M3 |
| Any pair with Earshot open on at least one phone | Under 30 seconds | Phone matrix, M3 |
| Locked iPhone and locked Android phone | Under 2 minutes | Phone matrix, M3 |
| Two locked iPhones | Measured and reported; no target | Phone matrix, M2 and M3 |
| Battery use with sharing on | Under 4% per hour on the test phones | Battery run, M3 |
| Sightings resolved after a period offline | Any sighting less than 2 hours old | Phone matrix, M3 |
| Backend resolve latency, p95 | Under 200 ms at 50 requests per second on a developer machine | Load test, M6 |

## 4. Architecture

Two phones exchange only an 11-byte token payload over Bluetooth; everything meaningful goes through the backend.

&#91;embedded content: architecture · two phones, backend, database, catalogue\]

The coloured arrow is the only direct contact between phones. Every other arrow between a phone and the backend is an HTTPS call.

### Components

| Component | Responsibility | Built with |
| --- | --- | --- |
| App: screens | Onboarding, nearby feed, activity, settings | React Native, TypeScript, Expo Router |
| App: sharing logic | Now-playing state machine, API calls, resolve loop, token refill, written as one repeatable `tick()` | TypeScript |
| Native module `earshot-radio` | Advertising, scanning, short connections, the token schedule, the sightings queue; the foreground service on Android; Bluetooth state restoration on iPhone | Kotlin and Swift, Expo Modules API |
| Native module `earshot-now-playing` | Reports title and artist of the current track | Android media sessions; the iOS MediaPlayer framework |
| App: local store | Encounter history, inbox, settings, device secret | `expo-sqlite`, `expo-secure-store` |
| Shared package | Constants, payload codec, schemas, API types | TypeScript, Zod |
| Backend API | Devices, tokens, plays, resolve, reactions, blocks, reports | Node, TypeScript, Fastify |
| Database | All server state | PostgreSQL |
| Catalogue worker | Matches raw titles against a public music catalogue, at most 1 request per second | In-process queue, MusicBrainz API |

### How one encounter happens

1. Phone A's music player starts a track. The now-playing module on phone A reports the title and artist.
2. After 10 seconds of continuous play, phone A sends the track to the backend (`PUT /v1/now-playing`).
3. Phone A makes its current token available over BLE: inside its broadcast on Android, through a short connection on iPhone. The token changes every 15 minutes.
4. Phone B detects phone A, obtains the token, and stores a sighting with the time. When the two phones connect, they swap tokens in both directions.
5. Phone B asks the backend what that token was playing at that time (`POST /v1/encounters/resolve`). If phone B is offline, the sighting waits up to 2 hours.
6. The backend returns the track and an encrypted encounter reference. Phone B shows the track in its feed and keeps it locally.
7. The owner of phone B taps a reaction. The backend stores it, and phone A collects it at its next sync (`GET /v1/inbox`).

### Trust boundaries

- The Bluetooth channel is public. Anyone nearby can read the broadcast, so it carries only a protocol version and a random token.
- Only the backend can link a token to a device, and it never returns that link to any client.
- Text typed or forged by a client is never shown to another user in production. The backend shows catalogue text only (section 7).

## 5. Proximity protocol (BLE)

Every phone advertises one service UUID and hands out an 11-byte payload: one version byte and a 10-byte random token issued by the backend. Android carries the payload in its broadcast. An iPhone cannot, so its payload is fetched over a short connection.

### Identifiers and payload

- `EARSHOT_SERVICE_UUID`, `EARSHOT_TOKEN_CHAR_UUID` and `EARSHOT_HELLO_CHAR_UUID` are three random version-4 UUIDs generated once in Milestone 0 and committed in `packages/protocol`. They never change.
- The payload is `version` (1 byte, `0x01`) then `token` (10 bytes from the backend's cryptographic random generator). A receiver ignores any other version.
- In JSON a token is 20 lowercase hex characters.
- `packages/protocol/test-vectors.json` holds at least three payloads with the exact bytes expected. The TypeScript codec is tested against it, and so are the Kotlin and Swift code that place bytes in a broadcast or a characteristic.

### What each platform broadcasts

| Part | Android | iPhone |
| --- | --- | --- |
| Advertising data | Flags and the complete list of 128-bit service UUIDs holding `EARSHOT_SERVICE_UUID` (21 bytes) | `EARSHOT_SERVICE_UUID` in the service UUID list; no local name |
| Scan response | Service data for `EARSHOT_SERVICE_UUID`: the 11-byte payload (29 bytes) | Not possible on iOS |
| Connectable | Yes | Yes |
| With the app in the background | Unchanged, kept alive by the foreground service | The UUID moves to Apple's overflow area, which only an iPhone scanning for that UUID can read |

Android uses legacy advertising so every phone can receive it. Neither platform broadcasts a device name, TX power or manufacturer data of its own.

### GATT service on both platforms

Each phone hosts the service `EARSHOT_SERVICE_UUID` with two characteristics. There is no pairing and no encryption: the content is as public as the broadcast.

| Characteristic | Property | Behaviour |
| --- | --- | --- |
| `EARSHOT_TOKEN_CHAR_UUID` | Read | Returns the current payload. Native code answers each read from the stored token table using the current time. The value is never cached, so iOS wakes the app to answer. |
| `EARSHOT_HELLO_CHAR_UUID` | Write with response | The connecting phone writes its own payload, only when it has a published play. The receiver checks length and version, then stores a sighting. One write per connection. |

A read is refused when the phone has no published play or its sharing session has ended.

### How a scanner obtains a token

1. Scan for `EARSHOT_SERVICE_UUID`. Ignore signals weaker than `MIN_RSSI` = -90 dBm.
2. If the advertisement contains service data with a valid payload, store a sighting. No connection is made.
3. Otherwise connect, discover the service, read the token characteristic, write the hello characteristic if this phone has a published play, and disconnect.
4. Keep to these limits: one connection at a time, `CONNECT_TIMEOUT` = 8 seconds, at most 6 connection attempts per minute, one exchange per peripheral identifier per slot, one retry after a failure.

### Which pairs find each other

| Scanner | Advertiser | Path | Expected |
| --- | --- | --- | --- |
| Android | Android | Service data | Works with both phones locked |
| iPhone, Earshot open | Android | Service data from the scan response | Works |
| iPhone, locked or in the background | Android | Connection: the iPhone reads the token and writes its own | Works, more slowly. This is also how the Android phone learns the iPhone's token. |
| Android | iPhone, Earshot open | Connection | Works |
| Android | iPhone, locked or in the background | None: Android cannot read the overflow area | Covered by the row above it, in the other direction |
| iPhone | iPhone, one or both in the background | Connection after reading the overflow area | Slow, and may fail when both are locked. Measured in Milestone 2. |

### Token lifecycle

| Constant | Value |
| --- | --- |
| `SLOT_SECONDS` | 900. Slots align to UTC quarter-hours: slot = floor(unix seconds / 900) |
| `TOKENS_PER_REQUEST` | 96 consecutive slots (24 hours), so a suspended iPhone app never runs out |
| `REFILL_BELOW` | 48 future slots left |
| `RESOLVE_WINDOW` | 2 hours after the slot ends |
| `CLOCK_TOLERANCE` | 60 seconds |

1. TypeScript requests tokens (`POST /v1/tokens`) when sharing starts and whenever fewer than `REFILL_BELOW` future slots are covered. It passes the table and the server-time offset to the native module, which stores them on disk.
2. Native code always serves the token of the current slot, using server time.
3. On Android, at each slot boundary the native module restarts advertising with the next payload. Restarting lets Android choose a new random Bluetooth address, so address and token change together.
4. On iPhone nothing is restarted. Each read is answered with the token for the current time, and iOS rotates the Bluetooth address itself.
5. With no valid token left, the phone stops advertising and keeps scanning.
6. A token belongs to one device and one slot. The backend deletes it when its resolve window closes.

### Advertising rules

- Advertise only while sharing is on and a play is published, plus 60 seconds after a pause.
- TypeScript gives the native module a `sharingUntil` time. After that time native code stops advertising and refuses reads, even if JavaScript has not run.
- Android start values: `ADVERTISE_MODE_BALANCED`, `ADVERTISE_TX_POWER_MEDIUM`, no timeout. They are tuned in the phone matrix test.
- If an Android phone reports `isMultipleAdvertisementSupported()` as false, run in discover-only mode and tell the user their phone cannot broadcast.

### Scanning rules

- Scan whenever sharing is on, always filtered on `EARSHOT_SERVICE_UUID`. Both platforms require the filter for background scanning.
- Android start values: `SCAN_MODE_BALANCED`, all matches, legacy packets.
- iPhone: declare the `bluetooth-central` and `bluetooth-peripheral` background modes, and create both Core Bluetooth managers with restoration identifiers so iOS can relaunch the app for Bluetooth events.
- A sighting is a token, the server-adjusted time it was first obtained, and the strongest signal strength seen. Keep one sighting per token and ignore the phone's own tokens.
- The native module persists the sightings queue. TypeScript drains it and calls resolve: every 30 seconds while it runs, and once on each wake on iPhone. It sends at most 20 sightings per call and drops any older than `RESOLVE_WINDOW`.
- A `pending` result is retried on the next three runs, then dropped.

### Behaviours to confirm on real phones in Milestone 2

Android:

- With the `neverForLocation` flag, Android filters some BLE beacons out of scan results. If Earshot's own packets are filtered on a test phone, stop and report. Do not add a location permission.
- Starting more than 5 scans within 30 seconds makes Android ignore further starts without an error. Never restart a scan in a loop.
- A scan that runs longer than about 30 minutes is downgraded. Restart the scan every 25 minutes.
- A scan without a filter stops when the screen turns off.
- When Bluetooth is switched off and on again, stop cleanly, show the state, and resume without user action.

iPhone:

- In the background, advertising is slower and scanning reports each phone once, at a lower rate.
- With the screen off an iPhone scans passively and receives no scan response, so it needs the connection path to reach an Android phone.
- iOS gives the app only a few seconds of running time per Bluetooth event. Answering a read, publishing the track and resolving sightings must fit in that time.
- If the user force-quits Earshot, iOS stops relaunching it for Bluetooth events and sharing ends. No code runs after the swipe, so the app tells the user in two ways: a best-effort notification at the moment of the swipe, and a message on the next open (section 9, "Force-quit on iPhone").

Both:

- A connected device can read the phone's Bluetooth name, which is set by the owner. Record what each test phone returns (section 10).

## 6. Now-playing detection

The `earshot-now-playing` module gives TypeScript the same answer on both platforms: the current track, or nothing. Android reads any allowlisted player. iPhone reads Apple Music only.

### Module interface seen from TypeScript

- `getCurrent()` returns the current track or null: `title`, `artist`, `album`, `durationMs`, `positionMs`, `isPlaying`.
- A `change` event fires when the track or the playback state changes while the app process is running.
- `getAccess()` returns `granted`, `denied` or `undetermined`. `requestAccess()` asks for it, and `openSettings()` opens the right system page.
- Android only: `getAllowedApps()` and `setAllowedApps()`.

### Android mechanism

1. Declare `EarshotNotificationListener`, a `NotificationListenerService`, inside the module. It exists only to unlock media-session access. Its notification callbacks stay empty: the app never reads notification content.
2. With the listener enabled, call `MediaSessionManager.getActiveSessions(listenerComponent)` and register `addOnActiveSessionsChangedListener`.
3. For each `MediaController` whose `packageName` is on the allowlist and enabled by the user, register a `MediaController.Callback` for metadata and playback-state changes.
4. The current track comes from the controller in state `PLAYING`. With several playing, take the one that started most recently.
5. Read `METADATA_KEY_TITLE`, `METADATA_KEY_ARTIST` (fall back to `METADATA_KEY_ALBUM_ARTIST`), `METADATA_KEY_ALBUM` and `METADATA_KEY_DURATION`. Trim whitespace.

Default allowlist. Verify every package name against Google Play before release. The user can switch each app off in settings.

| App | Package |
| --- | --- |
| Spotify | `com.spotify.music` |
| YouTube Music | `com.google.android.apps.youtube.music` |
| Apple Music | `com.apple.android.music` |
| Deezer | `deezer.android.app` |
| Tidal | `com.aspiro.tidal` |
| Amazon Music | `com.amazon.mp3` |
| SoundCloud | `com.soundcloud.android` |
| Qobuz | `com.qobuz.music` |

Never add browsers, the main YouTube app, video players, podcast-only apps or audiobook apps. The name of the source app never leaves the phone.

### iPhone mechanism

1. Add `NSAppleMusicUsageDescription` through the app config and request access with `MPMediaLibrary.requestAuthorization`.
2. On the main thread, read `MPMusicPlayerController.systemMusicPlayer`: its `nowPlayingItem` (title, artist, album title, duration), `playbackState` and `currentPlaybackTime`.
3. Call `beginGeneratingPlaybackNotifications()` and observe now-playing-item and playback-state changes. They arrive only while the app is running.
4. iOS does not deliver these changes while the app is suspended. TypeScript therefore calls `getCurrent()` on every wake: when the app opens and on each Bluetooth event.
5. The system music player reflects Apple's Music app only. Playback in Spotify or any other app is invisible to Earshot, and the home screen says so.

### What counts as a shareable track

- Title and artist are both present after trimming.
- Duration, when known, is between 30 seconds and 20 minutes. This drops most ads, podcasts and long mixes.
- On Android, the metadata does not mark the item as an advertisement.
- The track has played continuously for `PUBLISH_AFTER` = 10 seconds. On a wake, a playback position of 10 seconds or more counts.

### State machine

The state machine is pure TypeScript with an injected clock, shared by both platforms and fully unit-tested.

| State | Enter when | On enter |
| --- | --- | --- |
| Idle | Nothing shareable is playing | Nothing |
| Candidate | A shareable track starts playing | Start the 10-second timer |
| Published | The timer ends and the same track is still playing | `PUT /v1/now-playing`, tell the radio module to advertise |
| Paused | A published track is paused or its player stops | Start the 60-second grace timer |

- Paused returns to Published if the same track resumes within 60 seconds. No new API call is needed.
- Paused moves to Idle when the grace timer ends: `DELETE /v1/now-playing`, stop advertising.
- A different shareable track at any point moves to Candidate for the new track. The old play ends when the new one is published or the grace timer ends.
- While a track is Published, the app re-sends `PUT /v1/now-playing` every 10 minutes, or at the next wake after that, so the backend knows the play is still live (section 7).
- If the backend answers `not_shared`, the app does not advertise for that track and the home screen shows the reason.
- If the API call fails, retry with backoff (2, 4, 8 seconds, then every 30 seconds) while the track is still playing.

### When access is missing

Sharing cannot start without notification access on Android or media-library access on iPhone. The home screen explains why and opens the system settings page. If access is revoked while sharing is on, stop the session and show the same explanation.

## 7. Backend API

The backend exposes eleven JSON endpoints under `/v1`. Every call except registration and health carries the device secret.

### Conventions

- HTTPS only in production. JSON bodies in UTF-8. Times are ISO 8601 strings in UTC.
- Authentication: `Authorization: Bearer <secret>`. The secret is 32 random bytes in base64url, issued once at registration. The backend stores only its SHA-256 hash.
- Errors: `{ "error": { "code": "...", "message": "..." } }` with codes `invalid_request` (400), `unauthorized` (401), `not_found` (404), `rate_limited` (429, with `Retry-After`) and `server_error` (500).
- Request and response schemas are written in Zod in `packages/protocol`, so the app and the backend use the same types. `apps/backend/openapi.json` is generated from them. One example per endpoint lives in `packages/protocol/api-examples/` and is checked by the backend and app tests.

### Endpoints

| Endpoint | Purpose | Request body | Success |
| --- | --- | --- | --- |
| `POST /v1/devices` | Register an install. No auth. | `platform`, `appVersion`, `ageConfirmed` (must be true) | 201: `secret`, `serverTime` |
| `DELETE /v1/devices/me` | Delete everything held about this device | none | 204 |
| `POST /v1/tokens` | Issue tokens for the next 96 slots (24 hours). Repeating the call returns the same token for a slot already issued. | none | 200: `serverTime`, `tokens[]` of `token`, `validFrom`, `validTo` |
| `PUT /v1/now-playing` | Publish, replace or refresh the current play | `title`, `artist`, `album?`, `durationMs?` | 200: `status` (`shared`, `pending`, `not_shared`), `reason?` |
| `DELETE /v1/now-playing` | End the current play | none | 204 |
| `POST /v1/encounters/resolve` | Turn sightings into tracks | `sightings[]` (max 20) of `token`, `seenAt` | 200: `results[]`, one per sighting, same order |
| `POST /v1/reactions` | React to an encounter | `encounterRef`, `kind` | 204 |
| `GET /v1/inbox?cursor=` | Reactions received and today's reach | none | 200: `reactions[]`, `reachedToday`, `cursor` |
| `POST /v1/blocks` | Block the person behind an encounter | `encounterRef` | 204 |
| `POST /v1/reports` | Report an encounter | `encounterRef`, `reason` (`offensive`, `not_music`, `other`) | 204 |
| `GET /v1/health` | Liveness. No auth. | none | 200: `status` |

`platform` is `android` or `ios`. The API is otherwise identical for both.

### Plays

- `title` and `artist`: 1 to 200 characters after trimming, Unicode NFC, control characters removed. `album`: up to 200. `durationMs`: 30,000 to 1,200,000 when present.
- A `PUT` for a different track ends the open play and creates a new one with `started_at` = receipt time minus 10 seconds.
- A `PUT` for the same track as the open play only sets `refreshed_at`. The app refreshes every `PLAY_REFRESH` = 10 minutes while the track is published.
- A play ends on `DELETE`, on the next different `PUT`, or `PLAY_TIMEOUT` = 12 minutes after its last refresh.

### Resolve

For each sighting the backend runs these steps and stops at the first that applies:

1. Token unknown, past its resolve window, or `seenAt` outside the token's slot by more than 60 seconds: `expired`.
2. Token belongs to the caller, or either device has blocked the other: `none`.
3. The caller already got a final answer for this token: `duplicate`. The app keeps the result it stored; if that answer was lost in transit, the sighting is dropped.
4. No play of that device covers `seenAt` (60 seconds of tolerance): `none`.
5. The play's catalogue lookup is still running: `pending`.
6. The play did not match the catalogue: `none`.
7. Otherwise `ok`, with `encounterRef` and `track` (`title`, `artist`, `album?`, `artworkUrl?`).

On `ok` the backend adds one to the observed device's reach for the day, at most once per observer per day. A result never contains a device identifier, and `none` never says which rule produced it.

### Encounter reference

- `encounterRef` is the JSON `{ observed, observer, track: { title, artist }, exp }` encrypted with AES-256-GCM under `ENCOUNTER_REF_KEY`, then base64url of nonce, ciphertext and tag.
- `exp` is 24 hours after the resolve. The nonce is random, so two references to the same person never look alike.
- The backend rejects a reference that is expired or whose `observer` is not the caller (`invalid_request`).

### Reactions and inbox

- `kind` is one of `love`, `fire`, `same`, `new`, `wave`. The app maps each to an icon and a short label.
- One reaction per `encounterRef`, enforced with a unique hash of the reference. The stored row has the target device, kind, track title and artist, and time. It has no sender.
- A reaction to someone who blocked the caller returns 204 and is not stored.
- `GET /v1/inbox` returns up to 50 reactions newer than `cursor`, each with `id`, `kind`, `track`, `at`. `reachedToday` counts the current UTC day.

The "receive reactions" setting is local to the phone. When it is off, the app neither shows nor notifies reactions, and the backend still deletes them after 30 days.

### Catalogue modes

`CATALOG_MODE` selects how track text is produced.

- `passthrough`: the cleaned client text is used as is and the status is `shared` at once. The server refuses to start in this mode when `NODE_ENV` is `production`.
- `musicbrainz`: only catalogue text is shown to other users.

In `musicbrainz` mode:

1. Build `norm_key` from artist and title: lowercase, Unicode NFKC, bracketed and dashed suffixes removed ("(feat. X)", "- Remastered 2011", "- Radio Edit"), punctuation and spaces collapsed.
2. Look in `catalog_tracks`. A matched row gives `shared`. An unmatched row checked in the last 30 days gives `not_shared` with reason `not_in_catalogue`.
3. On a miss the play is `pending` and a lookup is queued. The queue is in-process, holds one entry per `norm_key`, and is capped at 10,000. When full, the status is `not_shared` with reason `catalogue_busy`.
4. The worker sends at most one request per second to the MusicBrainz recording search, with the `User-Agent` from `MB_USER_AGENT` in the form `Earshot/<version> ( <contact> )`.
5. Accept the top result when its score is 90 or more and its normalised artist equals the request's. Store the catalogue title, artist, album and identifiers.
6. For cover art, check `https://coverartarchive.org/release/<release id>/front-250` with a `HEAD` request through the same queue. Store the URL, or null on 404.
7. On HTTP 503, back off. After 3 failed attempts mark the key unmatched for 24 hours.

### Rate limits

Counters are in memory behind a `RateLimiter` interface, which is enough for one backend instance. The IP address is used for the registration limit only and is never stored.

| Call | Limit |
| --- | --- |
| `POST /v1/devices` | 10 per hour per IP address |
| `POST /v1/tokens` | 30 per hour per device |
| `PUT /v1/now-playing` | 240 per hour per device |
| `POST /v1/encounters/resolve` | 120 calls and 600 sightings per hour per device |
| `POST /v1/reactions` | 60 per hour per device |
| `GET /v1/inbox` | 60 per hour per device |
| `POST /v1/blocks` | 100 per day per device |
| `POST /v1/reports` | 20 per day per device |

## 8. Data model and retention

The server keeps no record of who met whom, apart from the blocks and reports a user creates. What a device played is kept for 2 hours, and nothing identifies a person.

### Server tables (PostgreSQL)

| Table | Columns | Deleted |
| --- | --- | --- |
| `devices` | `id`, `secret_hash`, `platform`, `app_version`, `created_at`, `last_seen_at` | On request, or after 180 days without a call |
| `beacon_tokens` | `token` (primary key), `device_id`, `valid_from`, `valid_to` | 2 hours after `valid_to` |
| `plays` | `id`, `device_id`, `raw_title`, `raw_artist`, `raw_album`, `duration_ms`, `norm_key`, `catalog_track_id`, `match_status`, `started_at`, `refreshed_at`, `ended_at` | 2 hours after `ended_at` |
| `catalog_tracks` | `id`, `norm_key` (unique), `status`, `title`, `artist`, `album`, `recording_id`, `release_id`, `artwork_url`, `checked_at` | Never. It is catalogue data, not personal data. Unmatched rows are rechecked after 30 days. |
| `reactions` | `id`, `target_device_id`, `kind`, `track_title`, `track_artist`, `ref_hash` (unique), `created_at` | 30 days after `created_at` |
| `blocks` | `blocker_device_id`, `blocked_device_id`, `created_at` | When either device is deleted |
| `reports` | `id`, `reporter_device_id`, `reported_device_id`, `track_title`, `track_artist`, `reason`, `created_at` | After 90 days |
| `reach_daily` | `device_id`, `day`, `count` | After 30 days |
| `dedupe_keys` | `key` (primary key), `expires_at` | At `expires_at` |

- `match_status` is `pending`, `matched`, `unmatched` or `passthrough`.
- `dedupe_keys` holds two kinds of keyed hash (HMAC-SHA-256 under `DEDUPE_KEY`): observer plus token, kept until the token's resolve window closes; and observer plus observed plus day, kept 48 hours. The hash cannot be reversed into device ids without the server key.
- Deleting a device removes its tokens, plays, reactions received, blocks and reach in the same transaction. Reports keep the track text and reason with both device columns set to null.
- A purge job runs every 5 minutes and enforces every "Deleted" rule above. It takes the clock as a parameter so tests can move time.
- Application logs never contain request bodies, tokens, secrets or IP addresses.

### On the phone

| Store | Content | Kept |
| --- | --- | --- |
| Radio module: sightings queue (native file) | `token`, first-seen time, strongest RSSI | Until drained by TypeScript, or 2 hours |
| Radio module: token table (native file) | Own tokens with validity, server-time offset, `sharingUntil` | Until expired |
| SQLite: `encounters` | `encounter_ref`, `title`, `artist`, `album`, `artwork_url`, `seen_at`, `reaction_sent`, `hidden`, `notified` | User setting: 7, 30 (default) or 90 days |
| SQLite: `inbox` | Reaction `id`, `kind`, track title and artist, `at`, `read` | 30 days |
| SQLite: `settings` | Settings, allowed apps, inbox cursor, time of the last nearby-songs notification and today's count | Until the app is reset |
| Secure store (iOS Keychain, Android Keystore) | Device secret | Until the app is reset |

"Delete my data" calls `DELETE /v1/devices/me`, then wipes every local store and returns to onboarding.

## 9. Mobile app (React Native)

The app is one Expo project in TypeScript with two local native modules. Native code owns the radio and the track reader; TypeScript owns everything else.

### Layout of `apps/mobile`

```text
apps/mobile/
  app.config.ts              # permissions, background modes, plugins
  app/                       # Expo Router screens
  src/
    sharing/                 # state machine, tick(), token refill, resolve loop
    api/                     # typed client built on packages/protocol
    db/                      # expo-sqlite schema and queries
    ui/                      # components, theme, strings
  modules/
    earshot-radio/           # android/ (Kotlin), ios/ (Swift), src/ (TypeScript types)
    earshot-now-playing/     # same structure
  plugins/                   # config plugins for manifest and Info.plist entries
```

### Who owns what

| Concern | Owner | Reason |
| --- | --- | --- |
| Advertising, scanning, connections, answering reads and writes | Native, `earshot-radio` | Must work while JavaScript is suspended |
| Token of the current slot and the `sharingUntil` cut-off | Native, `earshot-radio` | A read must be answered within seconds of a wake |
| Sightings queue | Native, `earshot-radio` | Sightings arrive when JavaScript may not be running |
| Reading the current track | Native, `earshot-now-playing` | Platform APIs |
| Now-playing state machine, publish, token refill, resolve, inbox | TypeScript, in `tick()` | One implementation and one test suite for both platforms |
| Screens, history, settings | TypeScript | Shared user interface |

### Radio module interface seen from TypeScript

- `startSharing({ serviceUuid, tokenCharUuid, helloCharUuid, sharingUntil })` and `stopSharing()`.
- `setTokens(tokens, serverTimeOffsetMs)`.
- `setAdvertising(enabled)`, switched on while a play is published.
- `drainSightings(max)` returns queued sightings and removes them.
- `getState()` returns Bluetooth power, permission, whether it is advertising and scanning, whether the phone can advertise, and counters.
- Events: `stateChange`, `sighting`, and `wake`, which fires on iPhone for each Bluetooth event received in the background.

### The tick

`tick()` is safe to call at any time and any number of times. Each call does, in order:

1. Stop the session if `sharingUntil` has passed.
2. Read the current track, advance the state machine, and publish, refresh or delete the play as needed.
3. Refill tokens when fewer than `REFILL_BELOW` remain.
4. Drain sightings and resolve them.
5. Poll the inbox if the last poll is more than 5 minutes old.
6. Post the nearby-songs and reactions notifications if they are due ("Notifications" below).

A tick spends at most 8 seconds on network calls, so it fits inside an iPhone background wake.

| Situation | What calls `tick()` |
| --- | --- |
| App open, both platforms | A 30-second timer and the now-playing `change` event |
| Android, in the background or locked | The same timer, kept running by a Headless JS task hosted in the radio module's foreground service |
| iPhone, in the background or locked | The radio module's `wake` event |

Confirm in Milestone 2 that Headless JS keeps the timer running with the screen off. If it does not, the foreground service emits the 30-second trigger as a native event.

### Android configuration

Set through the app config and a config plugin:

- Minimum Android 12 (API 31), target API 36, which Google Play requires for new apps.
- `BLUETOOTH_SCAN` with `android:usesPermissionFlags="neverForLocation"`, `BLUETOOTH_ADVERTISE` and `BLUETOOTH_CONNECT`.
- `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CONNECTED_DEVICE` and `INTERNET`.
- `<uses-feature android:name="android.hardware.bluetooth_le" android:required="true" />`.
- The notification listener service, protected by `BIND_NOTIFICATION_LISTENER_SERVICE`.
- A `<queries>` block listing the allowlisted music packages, for the "Open in" links.
- The foreground service has type `connectedDevice`. It starts only from a user action inside the app, after the Nearby devices permission is granted, and never at boot.
- Its ongoing notification shows the state ("Sharing: \<title>" or "Waiting for music") with Pause and Stop actions.
- No location permission, no contacts, no microphone, no boot receiver. A CI step fails if the merged manifest contains a location permission.

### iPhone configuration

Set through the app config:

- `NSBluetoothAlwaysUsageDescription`: "Earshot uses Bluetooth to swap an anonymous code with people nearby."
- `NSAppleMusicUsageDescription`: "Earshot reads the title and artist of the song playing in Apple Music so people nearby can see it while sharing is on."
- `UIBackgroundModes`: `bluetooth-central` and `bluetooth-peripheral`.
- No location usage key. A CI step fails if the generated Info.plist contains one.
- The minimum iOS version is the lowest one the chosen Expo SDK supports.
- The radio module creates its Core Bluetooth managers at app launch, before JavaScript loads, so a background relaunch can answer a read at once.
- iPhone has no ongoing notification. The home screen shows the sharing state, and a local notification tells the user when a session has ended.
- The app delegate's `applicationWillTerminate` schedules the "Sharing stopped" notification when sharing is on ("Force-quit on iPhone" below).

### Screens

| Screen | Content |
| --- | --- |
| Onboarding | What Earshot does and what strangers can see; age confirmation; Bluetooth permission; music access (notification access on Android with the disclosure below, media library on iPhone); notifications permission; on Android, the app allowlist |
| Nearby (home) | Sharing switch with auto-off choice; "Now sharing" card or the reason nothing is shared; feed of encounters, newest first |
| Encounter actions | Open in a music app, react, hide, block, report |
| Activity | "Your music reached N people today"; reactions received |
| Today's tape (added 2026-12-12) | Today's local encounters in the order they were crossed, side A before noon and side B after; erase today's encounters after a confirmation; share the cassette as an image through the system share sheet (no photo-library permission). Local only: nothing is sent |
| Settings | Allowed apps (Android), auto-off default, history length, receive reactions on or off, songs nearby notifications on or off, clear history, delete my data, privacy policy, licences |
| Diagnostics (debug builds only) | Radio state, counters, current token, last wake, and buttons to publish a test track and inject a simulated sighting |

Disclosure shown on Android before the notification-access settings page opens: "Earshot uses notification access for one thing: reading the title and artist of music playing in the apps you choose. It does not read or store your notifications."

### States the home screen must handle

- Bluetooth off.
- Bluetooth permission denied.
- Music access missing.
- Android phone that cannot broadcast (discover-only mode).
- Offline, with the number of sightings waiting.
- Sharing on, nothing playing.
- iPhone: music may be playing in an app Earshot cannot see. Show "On iPhone, Earshot works with Apple Music."
- iPhone: the app was force-quit while sharing. On next open, say that sharing stopped and offer to turn it back on ("Force-quit on iPhone" below).
- Track not shared, with the reason from the backend.

### "Open in" links

The app builds a search link from artist and title, opens it with the system link handler, and also offers "Copy". Check on a test phone of each platform that each link opens the search screen of its app.

| App | Link |
| --- | --- |
| Spotify | `https://open.spotify.com/search/<query>` |
| YouTube Music | `https://music.youtube.com/search?q=<query>` |
| Apple Music | `https://music.apple.com/search?term=<query>` |
| Deezer | `https://www.deezer.com/search/<query>` |

### Notifications

All notifications are local, posted by the app itself; the backend never sends any.

- Android channel "Sharing status": low importance, ongoing, required by the foreground service.
- Reactions on both platforms: a local notification, at most one per 10 minutes, grouping the reactions received since the last one. On iPhone it appears when the app next runs.

#### Songs nearby

A local notification tells the user that new songs were found nearby. It is on by default and can be turned off in settings.

- Posted at step 6 of the tick, from encounters resolved `ok` that are not yet `notified`. On Android this happens in the background through the foreground service. On iPhone it happens during a Bluetooth wake, so it is best effort, like discovery itself.
- Grouped: at most one notification per `NEARBY_NOTIFY_GAP` = 10 minutes, covering every new encounter since the last one. One song: "Song nearby: \<title> · \<artist>". Several: "N new songs nearby: \<title> · \<artist> and N−1 more".
- Capped at `NEARBY_NOTIFY_DAILY_MAX` = 12 per local day. After the cap, encounters still appear in the feed without a notification.
- Never posted while the app is in the foreground (the feed updates instead), and never for a hidden encounter or one from a blocked device. A token already resolved returns `duplicate` (section 7), so the same person and track is notified once.
- Each notified encounter is marked `notified` in SQLite, whether or not the system displayed the notification.
- Tapping the notification opens the Nearby feed.
- Android channel "Songs nearby": default importance, no sound, grouped. iPhone: thread identifier `nearby`.
- The text contains only the track title and artist, which are public by design. Nothing in it identifies the other person.

#### Force-quit on iPhone

iOS runs no code after the user swipes Earshot away, and the server cannot tell a force-quit from a phone that simply has nobody nearby. Detection is therefore local:

- When sharing starts, the app stores `sharing_on` = true and `sharingUntil` in SQLite, next to the native token table.
- `applicationWillTerminate`: if sharing is on, schedule a local notification in 1 second: "Sharing stopped because Earshot was closed. Open it to share again." iOS calls this only when the app is still running at the moment of the swipe, so this is best effort.
- On launch: if `sharing_on` is true, `sharingUntil` is in the future, and the launch did not come from Core Bluetooth state restoration, the app was force-quit or the phone restarted. Show the home state "Sharing stopped because Earshot was closed" with a "Turn sharing back on" button, then set `sharing_on` = false so the message shows once.
- A relaunch by state restoration means iOS ended the app itself, for example to free memory. Sharing continues silently.

### Quality bar

- All text in one strings file, English first. Light and dark themes. Accessibility labels on every control; layouts hold at the largest system font size.
- Development builds talk to a local backend over HTTP on the LAN. Release builds allow HTTPS only on both platforms.
- The Diagnostics screen and its test buttons are absent from release builds.
- No analytics or advertising SDKs.

## 10. Privacy, safety and abuse

A stranger learns one thing from Earshot: a song was playing near them. The twelve rules below keep it that way, and each one that can be tested has a test.

### Rules

1. Off means off. With sharing off, the app does not advertise, scan or call the backend, except for an action the user starts, such as deleting their data.
2. No identifier of a device or person is ever sent to another device. Resolve and inbox responses contain no id other than `encounterRef` and the reaction `id`.
3. Two encounter references for the same person never match, so the app cannot recognise a returning stranger.
4. The app requests no location permission. The backend database and application logs hold no IP address.
5. Only tracks from supported apps are read: on Android the allowlisted apps the user left enabled, on iPhone Apple Music. The source app is not sent.
6. What Earshot sends over Bluetooth is a version byte and a token, nothing else, and the token changes every 15 minutes.
7. In production, text shown to other users comes from the catalogue, never from a client.
8. Every retention period in section 8 is enforced by the purge job.
9. "Delete my data" removes all server data for the device within the request.
10. A block works in both directions and is never revealed to the blocked person.
11. Reactions come from a fixed set, one per encounter, are rate-limited, and can be switched off by the receiver.
12. The app shows no distance, direction or signal strength for an encounter.

### Threats and what remains

| Threat | Mitigation | What remains |
| --- | --- | --- |
| Someone follows a person by their Bluetooth signal | The token changes every 15 minutes and the Bluetooth address rotates; nothing stable is sent by Earshot | Tracking within one 15-minute slot by someone already nearby |
| A nearby device connects and reads the phone's Bluetooth name | Earshot never reads, sends or shows that name; onboarding suggests renaming a phone whose name contains the owner's name | The operating system gives the name to any device that connects. Earshot cannot hide it. |
| Someone works out which person nearby is playing a track | No distance or direction shown; onboarding says plainly that people close by may guess | In a small or empty space the listener is easy to guess. This is inherent to the product. |
| A regular fellow commuter recognises someone by a rare track | References are unlinkable; history is local only | Unusual taste repeated daily can act as a fingerprint |
| Neighbours learn what someone plays at home | Sharing sessions end automatically, default 3 hours; on Android the ongoing notification is always visible | Bluetooth passes through walls while a session is on |
| A modified app pushes offensive text to nearby phones | Catalogue-only text in production; report and block | A real track with an offensive title is still shown |
| Someone sends forged or replayed tokens to a phone | One write per connection, a limit on connections per minute, and the backend rejects unknown tokens | A replayed real token can show a track from someone who is not nearby |
| A scraper collects what an area listens to | It must be physically present; one resolve per token per device; rate limits; device attestation in Milestone 6 | A determined person with a phone on site can log what plays around them |
| Fake installs flood someone with reactions | One reaction per encounter, hourly limit, receiver can switch reactions off | Low-volume nuisance |
| The backend database leaks | No names, emails, phone numbers or locations; plays kept 2 hours; secrets stored as hashes | Two hours of anonymous play history |

### What onboarding must say in plain words

- People near you can see the song you are playing while sharing is on.
- They do not see your name, your phone or where you are, but someone standing close may guess it is you.
- Sharing stops when you turn it off or when the timer ends. On iPhone it also stops if you swipe Earshot away in the app switcher.
- Earshot never reads your notifications and never uses your location.

Onboarding also suggests renaming the phone if its Bluetooth name contains the owner's name, because a device that connects can read it.

### Compliance work

The agent drafts `docs/PRIVACY_POLICY_DRAFT.md`, the Google Play Data safety answers and the App Store privacy answers from sections 8 and 10. A qualified person reviews them before launch (section 14). Listening habits combined with proximity are personal data under GDPR, so consent, the minimum age and the need for an impact assessment are part of that review.

## 11. Repository layout, tooling and conventions

One pnpm workspace holds the app, the backend and the shared protocol package, with one `pnpm run check` that proves they agree.

```text
earshot/
  CLAUDE.md
  package.json                  # workspace scripts
  pnpm-workspace.yaml
  docker-compose.yml            # PostgreSQL for local work and tests
  .github/workflows/ci.yml
  docs/
    SPEC.md                     # this document
    progress/M0.md ...          # one file per milestone
    HUMAN_TODO.md
    TEST_PHONE_MATRIX.md
    PRIVACY_POLICY_DRAFT.md
  packages/
    protocol/
      src/constants.ts          # every constant and UUID from this spec
      src/codec.ts              # payload encode and decode
      src/api.ts                # Zod schemas and types for every endpoint
      test-vectors.json
      api-examples/             # one JSON example per endpoint
  apps/
    backend/
      openapi.json              # generated
      src/                      # server.ts, routes/, services/, jobs/, db/
      test/
      tools/sim.ts              # two fake devices, end to end
    mobile/                     # layout in section 9
```

### Workspace scripts

| Script | Does |
| --- | --- |
| `pnpm run bootstrap` | Installs packages, starts PostgreSQL, runs migrations |
| `pnpm run dev` | Runs the backend on port 8080 with `CATALOG_MODE=passthrough` |
| `pnpm run check` | Lint, type check and tests for protocol, backend and app; Android native unit tests, Android debug build and manifest check |
| `pnpm run check:ios` | On a Mac: Swift unit tests, an iPhone debug build and the Info.plist check |
| `pnpm run sim` | Runs `tools/sim.ts`: registers two fake devices, publishes a play, resolves a token, sends a reaction, prints each step |
| `pnpm run android` and `pnpm run ios` | Build the development build and install it on a connected phone |

### Backend conventions

- TypeScript in strict mode, Fastify, Zod, Drizzle ORM with SQL migrations, Vitest, ESLint and Prettier.
- Tests run against a real PostgreSQL from `docker-compose.yml`, never a mock of the database.
- Time comes from an injected `Clock`. No test sleeps.
- MusicBrainz is called only through one client class. Tests use recorded responses; CI makes no live calls.
- Configuration comes from environment variables, validated at start-up.

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | Listening port, default 8080 |
| `NODE_ENV` | `development`, `test` or `production` |
| `ENCOUNTER_REF_KEY` | 32 random bytes in base64, for encounter references |
| `DEDUPE_KEY` | 32 random bytes in base64, for dedupe hashes |
| `CATALOG_MODE` | `passthrough` or `musicbrainz` |
| `MB_USER_AGENT` | Required in `musicbrainz` mode |

### App conventions

- TypeScript in strict mode, ESLint, Prettier, Jest with React Native Testing Library.
- Code in `src/sharing` imports neither React nor the native modules directly. It receives them as interfaces and is tested with fakes and a fake clock.
- Each native module has unit tests for what needs no radio: placing payload bytes, choosing the token for a given time, persisting the queue, and the `sharingUntil` cut-off.
- The backend URL comes from the app config: a LAN address for development builds, an HTTPS URL for release.
- Signing credentials come from EAS or from environment variables and are absent from the repository.

### Continuous integration

GitHub Actions runs three jobs on every push. `core` runs on Linux: protocol, backend with a PostgreSQL service, and the app's Jest tests. `android` runs on Linux: prebuild, native unit tests, debug build, manifest check. `ios` runs on macOS: prebuild, Swift tests, simulator build, Info.plist check. All three must pass before a milestone branch merges.

## 12. Milestones and acceptance criteria

Seven milestones run in order, riskiest first: Bluetooth between real phones of both platforms is proven in Milestone 2, before any product screen is built.

&#91;embedded content: roadmap · 7 milestones, 3 gates\]

Work stops at each gate until a person confirms the result.

Checks marked "Human" need real phones, a Mac or an account. The agent prepares exact steps in `docs/HUMAN_TODO.md` and waits for the result.

### M0. Skeleton

Build the workspace from section 11, its scripts, `docker-compose.yml`, a backend that answers `GET /v1/health`, and `packages/protocol` with the constants, three generated UUIDs, the codec and the test vectors. Create the Expo app with one empty screen and the two local native modules, each exposing a `ping()` function on both platforms. Add the config plugins and CI.

- [ ] `pnpm run bootstrap` then `pnpm run check` passes on a clean clone.
- [ ] Codec tests pass against `test-vectors.json`, including a test that the Android scan response is at most 31 bytes.
- [ ] CI is green on the milestone branch, including the Android debug build and the iPhone simulator build.
- [ ] Human: `pnpm run check:ios` passes on the Mac and a development build installs on an iPhone.
- [ ] Human: on one phone of each platform, the Diagnostics screen shows the answer of `ping()` from both native modules.

### M1. Backend core

Build every endpoint in section 7 in `passthrough` mode, with schemas in `packages/protocol`, the tables and purge job from section 8, rate limits, the generated OpenAPI file, the API examples, and the simulator.

- [ ] Each endpoint has tests for success, missing authentication and invalid input.
- [ ] Each resolve status in section 7 has a test, including a play selected by `seenAt` among several.
- [ ] A test asserts that resolve and inbox responses contain no device id, and that two references for the same pair differ.
- [ ] Purge tests move the clock and prove every retention rule in section 8.
- [ ] Each row of the rate-limit table has a test.
- [ ] The server refuses to start in `passthrough` mode when `NODE_ENV` is `production`.
- [ ] `pnpm run sim` prints a resolved track and a delivered reaction.

### M2. Bluetooth proximity (risk gate)

Build the radio module on both platforms: advertising, scanning, the GATT service, the connection path, the token table and schedule, the sightings queue and the `sharingUntil` cut-off. Add the Android foreground service with its Headless JS task, and the iPhone background modes with state restoration. In TypeScript, build `tick()` with token refill and resolve, the Bluetooth permission flows and the Diagnostics screen. Now-playing is faked by the "publish test track" button.

- [ ] TypeScript tests with a fake clock and a fake radio cover the order of a tick, the refill threshold, resolve batching, retry rules and queue expiry.
- [ ] Native unit tests on both platforms cover the token chosen for a given time, payload bytes, queue persistence and the `sharingUntil` cut-off.
- [ ] A test with fakes proves rule 1 of section 10: with sharing off, nothing advertises, scans or calls the backend.
- [ ] The manifest check and the Info.plist check pass.
- [ ] Human: part 1 of `docs/TEST_PHONE_MATRIX.md` is run and every cell is recorded.
- [ ] Human: two locked Android phones exchange tokens in under 30 seconds, and so does every pair with Earshot open on one phone.
- [ ] Human: each behaviour listed in section 5 is confirmed or reported in `docs/progress/M2.md`, including the Bluetooth name each phone exposes.

Gate: the owner reads the matrix, above all the locked-iPhone rows, and decides to continue, to change what the product promises on iPhone, or to stop.

### M3. Now-playing, end to end (product gate)

Build the now-playing module on both platforms, the state machine from section 6, the Android allowlist setting, the music-access steps, the publish, refresh and delete calls, advertising tied to the Published state, and a plain list of resolved encounters.

- [ ] State machine tests cover the 10-second delay, the 60-second pause grace, a track change, the 10-minute refresh, the duration and advertisement filters, the allowlist and the retry backoff.
- [ ] Human, part 2 of the matrix: an Android phone plays a song in Spotify, then in YouTube Music; an iPhone plays a song in Apple Music. The other phones show title and artist, and times are recorded against the targets in section 3.
- [ ] Human: pausing for more than 60 seconds stops that phone's broadcast.
- [ ] Human: a locked iPhone changes track in Apple Music; a nearby Android phone shows the new track after their next exchange.
- [ ] Human: a phone with no network for 10 minutes shows the track after reconnecting.
- [ ] Human: battery use over one hour of sharing is recorded for one phone of each platform.

Gate: the owner uses it for a day on both platforms and confirms the product is worth finishing.

### M4. Product screens and safety

Build onboarding, every home state, the feed with "Open in" links, reactions, the inbox poll and its notification, the songs nearby notification, force-quit detection on iPhone, the Activity screen, hide, block and report, settings, the auto-off timer, history length, clear history, and delete my data.

- [ ] Component and store tests cover each home state listed in section 9.
- [ ] Tests with the fake clock prove auto-off ends the session and old encounters are deleted locally.
- [ ] A test proves "Delete my data" calls the backend and wipes every local store, including the native token table and queue.
- [ ] Backend tests prove a block hides both directions as `none`, a reaction to a blocker is dropped, and one reference accepts one reaction.
- [ ] Tests with the fake clock cover the songs nearby notification: grouping within `NEARBY_NOTIFY_GAP`, the daily cap, no notification in the foreground, none for hidden or blocked encounters, the setting turned off, and each encounter notified once.
- [ ] Tests cover force-quit detection: a user launch with `sharing_on` and a future `sharingUntil` shows the message once; a state-restoration relaunch does not; an expired `sharingUntil` does not.
- [ ] Human: a fresh install completes onboarding on both platforms; an iPhone and an Android phone exchange a reaction; each "Open in" link opens the right app.
- [ ] Human: a locked Android phone shows one grouped notification when two phones playing music come into range; an iPhone shows one during a Bluetooth wake. Record whether the iPhone notification appeared and after how long.

### M5. Catalogue matching

Build the normaliser, the MusicBrainz client, the queue and worker, the `pending` flow on both sides, cover art in the feed, and the "not shared" reasons on the home screen.

- [ ] A table test covers at least 40 real title and artist variants: featured artists, remasters, live versions, radio edits, accents and non-Latin scripts.
- [ ] Client tests on recorded responses cover a match, a low score, an artist mismatch and a 503 back-off.
- [ ] A test proves the worker never sends more than one request per second.
- [ ] A test proves that in `musicbrainz` mode a resolve result never contains raw client text.
- [ ] Human: 20 popular tracks played on the test phones are matched and show cover art; misses are recorded in the progress file.

### M6. Launch hardening

Build device attestation on registration behind a flag (Play Integrity on Android, App Attest on iPhone), the release build configuration for both stores, the privacy policy draft, the Google Play Data safety and App Store privacy answers, the store listing texts, notes for App Review explaining the background Bluetooth use, a load-test script, and a README covering local runs and releases.

- [ ] With the flag on, registration without a valid attestation is rejected (tested with a fake verifier).
- [ ] The load test meets the latency target in section 3; results are recorded.
- [ ] `docs/PRIVACY_POLICY_DRAFT.md`, `docs/PLAY_DATA_SAFETY.md` and `docs/APP_STORE_PRIVACY.md` agree with sections 8 and 10.
- [ ] Release builds succeed for both platforms with signing set up, and contain neither the Diagnostics screen nor cleartext HTTP.
- [ ] Human: every task in section 14 is ticked.

Gate: release to TestFlight and to the Google Play internal testing track.

## 13. Testing strategy

Everything except radio behaviour is tested automatically. Bluetooth is tested by a person on real phones of both platforms, following a written matrix.

| Layer | Proves | Runs |
| --- | --- | --- |
| Protocol vectors | The TypeScript codec and the native byte handling agree | CI |
| Backend integration tests | API behaviour, privacy rules, retention and limits, on real PostgreSQL with a fake clock | CI |
| App unit tests (Jest) | State machine, `tick()`, stores and components, with fake native modules and a fake clock | CI |
| Native unit tests (JUnit, XCTest) | Token chosen by time, payload bytes, queue persistence, the `sharingUntil` cut-off | CI |
| Simulator (`pnpm run sim`) | The whole backend flow without phones | CI and locally |
| Phone matrix | Radio range, background behaviour and real music apps on both platforms | Human, at M2, M3 and before each release |
| Battery run | Drain per hour with sharing on | Human, at M3 and before launch |
| Load test | Resolve latency | Locally, at M6 |

### Phone matrix

The agent writes the full version in `docs/TEST_PHONE_MATRIX.md`. All phones are on the same Wi-Fi as the development machine, with development builds installed and the backend running with `pnpm run dev`.

Part 1, at Milestone 2. For each row, both phones have sharing on and a test track published. Place them 5 m apart and record the time until each Diagnostics screen lists the other phone's token. Stop a row at 5 minutes.

| Pair | States to test |
| --- | --- |
| Android and Android | Both locked |
| Android and iPhone | Android locked, with the iPhone open, then in the background, then locked |
| iPhone and iPhone | One open; both in the background; both locked |

Then run these steps:

1. Wait for the next quarter-hour. Each phone serves a new token and is seen again.
2. Turn Bluetooth off and on again on one phone of each platform. Sharing resumes without opening the app.
3. Force-quit Earshot on an iPhone, once with the app open and once from the background. Sharing stops, and the app says so when reopened. Record whether the "Sharing stopped" notification appeared in each case.
4. Repeat the Android pair at 15 m, then through one interior wall. Record the result and the signal strength.
5. With a BLE inspection app on a spare phone, connect to each test phone and record the Bluetooth name it returns.

Part 2, at Milestone 3:

6. An Android phone plays a track in Spotify. The other phones list its title and artist within the targets of section 3.
7. Repeat with YouTube Music.
8. An iPhone plays a track in Apple Music. The other phones list it.
9. Pause for 90 seconds. Diagnostics on that phone shows that advertising has stopped.
10. On a locked iPhone, skip to the next track from the lock screen. A nearby Android phone shows the new track after their next exchange.
11. Turn off Wi-Fi and mobile data on one phone, play a new track on another, wait 10 minutes, then restore the network. The track appears.
12. Leave the phones sharing for one hour with music playing. Record the battery level before and after for one phone of each platform.

Results go in the milestone's progress file as a table: step or row, result, time, notes.

### What the agent must not do

The agent never ticks a "Human" check, never replaces a failing test with a weaker one to get a pass, and never calls a live third-party service from CI.

## 14. Human-only tasks

These tasks need a person, an account, money or a legal judgement. The agent prepares everything around them and does not attempt them.

### Before Milestone 0

- [ ] Settle the decisions in section 16, or accept their defaults.
- [ ] Install the toolchain from section 2 on a Mac and create the empty repository.
- [ ] Join the Apple Developer Program and register the test iPhones.
- [ ] Have the test phones available: two iPhones and two phones running Android 12 or later.

### During the build

- [ ] Run the phone matrix at M2 and M3 and report results to the agent.
- [ ] Decide at each gate in section 12 whether to continue.
- [ ] Set a real contact address in `MB_USER_AGENT` before M5. MusicBrainz requires it and throttles anonymous clients.
- [ ] If Earshot will earn money, ask the MetaBrainz Foundation about commercial use of the MusicBrainz API, or plan to host a copy of the database.

### Before launch, Android

- [ ] Create the release signing key and store it outside the repository.
- [ ] Open a Google Play developer account and check its testing requirements for new accounts before fixing a launch date.
- [ ] In Play Console, declare the `connectedDevice` foreground service type and complete the Data safety form, content rating and target audience.
- [ ] Review the notification-access disclosure text against Google Play's User Data policy.
- [ ] Create a Google Cloud project for Play Integrity and give the agent the configuration for M6.

### Before launch, iPhone

- [ ] Create the app record in App Store Connect and set up signing, either managed by EAS or with your own certificates.
- [ ] Enable App Attest for the app identifier.
- [ ] Complete the App Store privacy answers and the age rating.
- [ ] Write the App Review notes: why the app uses Bluetooth in the background and why it reads Apple Music playback.

### Before launch, both

- [ ] Host the backend: a domain, HTTPS, PostgreSQL with backups, the secrets from section 11, and host access logs limited to 7 days.
- [ ] Have the privacy policy, terms of use, minimum age and GDPR position reviewed by a qualified person.
- [ ] Check that the public name is free as a trademark and on both stores, and supply the icon and store graphics.
- [ ] Run the full phone matrix and the battery run on the release builds.

## 15. Spotify on iPhone, and later work

Spotify listeners on iPhone are the main group v1 cannot serve as sharers, and only Spotify can change that. Nothing in this section is built in v1.

### Why Spotify on iPhone is not in v1

- iOS gives an app no way to read what another app is playing. The system player API reflects Apple's Music app only.
- The remaining route is Spotify's Web API, after the user signs in to Spotify inside Earshot.
- That API is capped as shown below, as of December 2026.

| Access level | Limit | Source |
| --- | --- | --- |
| Development Mode | 5 users per app; the owner needs Spotify Premium | [Spotify migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) |
| Extended access | A registered business, 250,000 monthly active users, presence in key markets, a launched service | [TechCrunch, February 2026](https://techcrunch.com/2026/02/06/spotify-changes-developer-mode-api-to-require-premium-accounts-limits-test-users/) |

An iPhone user without Apple Music can still turn sharing on, see the tracks of people nearby and react to them. Android is unaffected because it never calls Spotify.

When Earshot meets Spotify's criteria, apply for extended access and add Spotify as a second source behind the same now-playing interface. Confirm at that time that the currently-playing endpoint is offered at that access level; the migration guide does not say.

### Candidates after v1

- Letting an Android phone detect an iPhone that has Earshot in the background, by reading Apple's overflow advertisement. Its format is undocumented, so this is worth trying only if the Milestone 2 matrix shows a real gap.
- Push notifications for reactions.
- A cover-art proxy, so phones do not contact the Cover Art Archive directly.
- A visible sharing indicator on the iPhone lock screen.
- An Android Quick Settings tile for the sharing switch.
- More languages.

## 16. Open decisions

Eleven decisions belong to the owner. Each has a default, so the build is never blocked.

| Decision | Default if nobody decides | Needed before |
| --- | --- | --- |
| Minimum age | 16 and over, self-declared in onboarding | M4, then legal review before launch |
| Public name | Vice Versa (decided 2026-12-12; brand kit in `docs/brand/`). Code identifiers keep "earshot" | M6 |
| What the iPhone app promises if two locked iPhones rarely find each other | Keep the feature and say in the app that discovery works best with Earshot open | The M2 gate |
| Accepting that a connecting device can read the phone's Bluetooth name | Accept it, with the renaming hint in onboarding | The M2 gate |
| Build service | EAS Build, with local builds still possible | M0 |
| Commercial or not | Not commercial at launch: no ads, no payments | M5 |
| Backend hosting | One container plus managed PostgreSQL, in the EU | M6 |
| Languages | English only | M4 |
| Auto-off default | 3 hours | M4 |
| Songs nearby notification | On by default, grouped, at most one per 10 minutes and 12 per day | M4 |
| Crash reporting | None | M6 |

## Sources

Platform rules were checked on 8 and 9 December 2026.

- [Google Play: target API level requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en). New apps must target Android 16 (API 36).
- [Android: Bluetooth permissions](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions). Scan, advertise and connect permissions, the `neverForLocation` flag and its filtering side effect.
- [Android: foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types). Requirements for `connectedDevice` and the Play Console declaration.
- [Apple Developer Forums: BLE advertising in the background](https://developer.apple.com/forums/thread/814450). The overflow area, readable only by Apple devices scanning for the UUID.
- [Apple Developer Forums: background BLE scanning](https://developer.apple.com/forums/thread/775088). No scan response is requested while the screen is off.
- [Apple: MPMusicPlayerController](https://developer.apple.com/documentation/mediaplayer/mpmusicplayercontroller). The system music player reflects the Music app.
- [Expo: create-expo-module](https://docs.expo.dev/more/create-expo-module/). Local native modules in Swift and Kotlin.
- [Expo: React Native's New Architecture](https://docs.expo.dev/guides/new-architecture). Always enabled in current React Native versions.
- [React Native: Headless JS](https://reactnative.dev/docs/headless-js-android). Running JavaScript in an Android background service.
- [Spotify: February 2026 Web API migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide). Development Mode limits.
- [TechCrunch: Spotify changes developer mode API](https://techcrunch.com/2026/02/06/spotify-changes-developer-mode-api-to-require-premium-accounts-limits-test-users/). Extended access criteria.
- [MusicBrainz API: rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting). One request per second per IP address and the User-Agent rule.

Some statements come from general platform knowledge and are to be confirmed during the build, as each section says: the Android scan limits and the iPhone wake and force-quit behaviour in section 5, the media-session mechanism and package names in section 6, the link formats in section 9, and the exposure of the Bluetooth name in section 10.
