# M6. Launch hardening: documents

Branch: `m6-docs` (from `m5-catalogue-app`, 23d1eed). Written 2026-12-09 in parallel with the
backend (attestation, load test) and mobile release work of M6, which are recorded in their own
progress files.

## Written

| File                           | Content                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PRIVACY_POLICY_DRAFT.md` | Plain-language policy draft: controller, server data per table with retention, on-phone data, what others see, what is never collected, Bluetooth name, legal-basis placeholders, recipients (host, MusicBrainz, Cover Art Archive with the phone's IP), rights and "Delete my data", age 16+, open questions for the reviewer (consent, Art. 9, DPIA, age, access without account, cover art, host logs, terms) |
| `docs/PLAY_DATA_SAFETY.md`     | Answers per Play Data safety section and data type (collected, shared, ephemeral, required/optional, purposes), encryption in transit, deletion, IP addresses, other App content declarations, the permission list, the `connectedDevice` foreground service declaration text, the notification-listener disclosure and justification                                                                            |
| `docs/APP_STORE_PRIVACY.md`    | App Privacy answers per data type (linked, tracking, purposes), not-collected list, third parties, permission strings, age rating questionnaire and 16+ note                                                                                                                                                                                                                                                     |
| `docs/STORE_LISTING.md`        | Name, subtitle (26/30), promotional text, keywords (98/100), short description (78/80), full descriptions for both stores, honest about Apple Music only and slow locked-iPhone discovery; graphics list                                                                                                                                                                                                         |
| `docs/APP_REVIEW_NOTES.md`     | Apple notes (background modes, state restoration, Apple Music reading, one-device test path, video), likely guideline questions, developer test path with `tools/ble-peer`; Google Play app access, one-device test steps, policy points                                                                                                                                                                         |
| `README.md`                    | Rewritten: what Earshot is, layout, prerequisites, local runs, phone testing, environment variables, releases (EAS or local Gradle/Xcode, signing outside the repo, TestFlight, Play internal testing) and the SPEC §14 release checklist                                                                                                                                                                        |

## How the documents were checked

Each data-handling claim was checked against SPEC §8/§10 **and** the code:

| Claim                                                       | Checked in                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Server tables and columns                                   | `apps/backend/src/db/schema.ts` (nine tables plus `catalog_tracks.recheck_at`)                                                                                                                                                                                                                                                       |
| Retention periods                                           | `apps/backend/src/jobs/purge.ts` and `RETENTION` in `packages/protocol/src/constants.ts` (devices 180 days inactive, tokens 2 h after `valid_to`, plays 2 h after end or after `refreshed_at` + 12 min, reactions 30 days, reports 90 days, reach 30 days, dedupe keys at `expires_at`; catalogue never)                             |
| Delete cascade and report anonymisation                     | `ON DELETE CASCADE` / `SET NULL` in `schema.ts`                                                                                                                                                                                                                                                                                      |
| Logs hold no bodies, tokens, secrets, IPs                   | `apps/backend/src/app.ts` request serializer (method and route only), `apps/backend/test/logs.test.ts`                                                                                                                                                                                                                               |
| IP used for the registration limit only                     | `apps/backend/src/routes/api.ts` (`registerPerIp`), in-memory `RateLimiter`                                                                                                                                                                                                                                                          |
| Nothing registered before going on air                      | `apps/mobile/src/state/actions.ts` (`ensureRegistered` in `goOnAir`)                                                                                                                                                                                                                                                                 |
| Phone stores                                                | `apps/mobile/src/db/db.ts` (`settings`, `encounters`, `inbox`), `src/settings/`, `src/social/history.ts` (local retention), `src/social/reach.ts`, `src/sharing/sharing.ts` (state key), `src/api/device.ts` (secret in secure store), native files in `modules/earshot-radio` (`earshot-radio/` folder: config, session, sightings) |
| Delete my data                                              | `apps/mobile/src/social/deleteMyData.ts`                                                                                                                                                                                                                                                                                             |
| Permissions                                                 | `apps/mobile/app.config.ts` (`blockedPermissions`, Info.plist keys, background modes), `plugins/withEarshotAndroidManifest.js`, both module `AndroidManifest.xml`, `scripts/check-manifest.mjs`, and a debug merged manifest from a previous local build                                                                             |
| Notifications are local only                                | No `expo-notifications` in `apps/mobile/package.json`; `notify()` in the radio module (Kotlin `NotificationManager`, Swift `UNUserNotificationCenter`)                                                                                                                                                                               |
| No analytics or ads SDKs                                    | `apps/mobile/package.json` dependencies                                                                                                                                                                                                                                                                                              |
| Cover images loaded by the phone                            | `expo-image` with `artworkUrl` in `src/ui/radio/*`, URLs from `services/musicbrainz.ts` (`coverartarchive.org`, which redirects to `archive.org`)                                                                                                                                                                                    |
| MusicBrainz receives title and artist only, from the server | `apps/backend/src/services/musicbrainz.ts`                                                                                                                                                                                                                                                                                           |
| Notification-listener disclosure wording                    | `apps/mobile/src/ui/strings.ts` matches SPEC §9 word for word                                                                                                                                                                                                                                                                        |
| Age 16                                                      | `MINIMUM_AGE` in `packages/protocol`, onboarding strings                                                                                                                                                                                                                                                                             |

## Discrepancies found (reported, not fixed)

1. **No "session ended" local notification on iPhone.** SPEC §9 ("a local notification tells the
   user when a session has ended") was deferred from M2 to M4, and M4 built only the reactions
   notification. `notify()` is called only by `ReactionNotifier`. The App Store document says so.
2. **"Delete my data" leaves the Android allowlist mirror.** The now-playing module keeps the
   allowed package names and an "asked" flag in `SharedPreferences` (`earshot.nowplaying`,
   `MediaTracker.kt`); `deleteMyData` does not clear them. iOS also keeps a
   `earshot.terminatedWhileSharing` flag in `UserDefaults`. Neither is personal data sent anywhere,
   but SPEC §8/M4 say every local store is wiped.
3. **iPhone Keychain survives uninstall.** The device secret is in `expo-secure-store`; on iOS
   Keychain items usually outlive the app. `ensureRegistered()` reuses an existing secret, so a
   reinstall can continue the old server install (reach, pending reactions) instead of starting
   fresh. SPEC §8 says "until the app is reset". Suggested fix: when `onboarded` is false at start,
   forget any leftover secret.
4. **Backups.** The generated Android project has `allowBackup="true"`; `expo-secure-store` excludes
   only its own data. The SQLite history and radio files are eligible for Android Auto Backup, and
   on iPhone for iCloud/device backup. SPEC is silent; the privacy policy says catches stay on the
   phone. Decide whether to set `android.allowBackup: false` and exclude the files from iOS backup.
5. **Local stores beyond SPEC §8's table.** The SQLite `settings` table also holds daily reach
   totals for 14 days (`reach.daily`, added for the week bars), the sharing state with sightings
   waiting for resolve (up to 2 hours) and the inbox cursor, and the notifier state. Disclosed in
   the policy; SPEC §8 could list them.
6. **`catalog_tracks.recheck_at`** is not in SPEC §8 (added in M5, recorded there).
7. **Light theme**: SPEC §9 asks for light and dark; only dark exists (already in HUMAN_TODO).
8. **Extra Android permissions from libraries.** A debug merged manifest also lists
   `ACCESS_NETWORK_STATE`, `VIBRATE`, `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`,
   `ACCESS_LOCAL_NETWORK` and (debug only) `SYSTEM_ALERT_WINDOW`. SPEC §9 lists only its own. The
   final list must be read from the release merged manifest before filling Play Console.
9. **SPEC §1 stack** lists `expo-notifications`; the code deliberately does not use it (M0/M4).
10. **Report moderation.** Reports are stored for 90 days but there is no tool or process to review
    them. The review notes leave this as `[TO DECIDE]`.
11. **Privacy policy link in the app** is disabled until `privacyPolicyUrl` is set (already in
    HUMAN_TODO).

## Not done

- Nothing in the documents is legal advice; every `[TO DECIDE]` needs the owner or the reviewer.
- Device attestation was being built in parallel; the documents describe it conditionally and must
  be checked against the merged M6 backend code and its configuration variables.

## Checks

| Check                                                            | Result                             | How verified                                                                             |
| ---------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- |
| The three privacy documents agree with SPEC §8 and §10           | Pass (agent), pending human review | Cross-checked table above; consistency tables at the end of the Play and App Store files |
| Store text limits                                                | Pass                               | Lengths counted with a script                                                            |
| `pnpm exec prettier --write` on the files, `pnpm run check:core` | Pass                               | Run locally 2026-12-09 (exit 0; backend 205 tests)                                       |
