# Google Play: Data safety, permissions and declarations

> **Draft answers** for Play Console, from `docs/SPEC.md` §8–§10 and the code on branch
> `m5-catalogue-app`. The owner enters them in Play Console and a qualified person reviews them
> (SPEC §14). Google's definitions decide what counts as "collected" and "shared"; where the answer
> depends on an interpretation it is marked `[TO DECIDE: …]`. Keep this file in step with
> `docs/PRIVACY_POLICY_DRAFT.md`.

## 1. Overview questions

| Question                                                                   | Answer                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does your app collect or share any of the required user data types?        | **Yes**                                                                                                                                                                                                                                                                                                                                                                                                           |
| Is all of the user data collected by your app encrypted in transit?        | **Yes.** Release builds call the backend over HTTPS only (SPEC §9). Cover images are loaded over HTTPS from `coverartarchive.org` / `archive.org`. The Bluetooth broadcast is not encrypted, but it carries only a version byte and a random code that is not user data on its own.                                                                                                                               |
| Which of the following methods of account creation does your app support?  | **My app does not allow users to create an account.** Installs are anonymous.                                                                                                                                                                                                                                                                                                                                     |
| Do you provide a way for users to request that their data is deleted?      | **Yes.** Settings → "Delete my data" deletes all server data for the install in one request (`DELETE /v1/devices/me`) and wipes the app's local data. [TO DECIDE: Play asks for a web link for deletion requests when an app has accounts; Earshot has none. If a URL is still requested, link the privacy policy section that explains in-app deletion and the automatic deletion after 180 days of inactivity.] |
| Has your app successfully completed an independent security review (MASA)? | No (optional).                                                                                                                                                                                                                                                                                                                                                                                                    |
| Is your app's data collection committed to the Play Families Policy?       | Not applicable: not designed for children; target audience 16+ (section 5).                                                                                                                                                                                                                                                                                                                                       |

## 2. Data types

"Collected" means sent off the device to the developer's server. Data processed only on the phone
is not collected (Google's definition). Every collected item below is **processed, not sold**, and
none is used for advertising, marketing, personalisation or analytics.

### 2.1 Collected

| Play category → data type                                                                                                   | What Earshot sends                                                                                                                                                                                                                                                                     | Collected                                                                                                                         | Shared                                                             | Ephemeral?                                                                                     | Required or optional                                                                                                                                                                                                                                                                                                                    | Purposes                                                                       |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Device or other IDs**                                                                                                     | A random install identifier created by the server at registration, and a 32-byte secret the phone presents on each call (server keeps its SHA-256 hash only). Not the Android ID, not the advertising ID.                                                                              | Yes                                                                                                                               | No                                                                 | No (kept until deletion or 180 days inactive)                                                  | **Required** (created the first time the user goes on air)                                                                                                                                                                                                                                                                              | App functionality; Fraud prevention, security and compliance (rate limits)     |
| **App activity → Other actions** [TO DECIDE: or "Other user-generated content"; music listening has no dedicated Play type] | While sharing is on: title, artist, album and duration of the song playing in an allowlisted music app the user enabled. The music app's name is not sent.                                                                                                                             | Yes                                                                                                                               | [TO DECIDE: see §3 — shown to people nearby at the user's request] | No (kept 2 hours after the song ends)                                                          | **Optional**: nothing is sent unless the user turns sharing on **and** plays music in an app they allowed. A user on air with nothing playing still sees songs from people nearby. (Sharing cannot start without music access, notification access on Android or media library on iPhone, but granting access sends nothing by itself.) | App functionality                                                              |
| **App activity → App interactions**                                                                                         | Reactions sent (one of five fixed kinds, tied to an encrypted encounter reference; the server stores the kind, the song and the time against the receiver, never the sender); blocks; reports with a fixed reason (`offensive`, `not_music`, `other`); a daily count of people reached | Yes                                                                                                                               | No                                                                 | No (reactions 30 days, reach 30 days, reports 90 days, blocks until either install is deleted) | **Optional**                                                                                                                                                                                                                                                                                                                            | App functionality; Fraud prevention, security and compliance (reports, blocks) |
| **App info and performance**                                                                                                | Platform (`android`/`ios`) and app version, at registration                                                                                                                                                                                                                            | Yes [TO DECIDE: Google may consider this not "user data"; declaring it is the cautious answer under "Other app performance data"] | No                                                                 | No                                                                                             | Required                                                                                                                                                                                                                                                                                                                                | App functionality                                                              |

### 2.2 Not collected

| Play category                                                                                                          | Why not                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Location (approximate, precise)                                                                                        | No location permission is requested (SPEC §10 rule 4; the CI manifest check fails on any location permission). `BLUETOOTH_SCAN` uses `neverForLocation`. The app shows no distance or direction. See §4 on IP addresses. |
| Personal info (name, email, user IDs, address, phone, race, political or religious beliefs, sexual orientation, other) | No account, no profile, no free text.                                                                                                                                                                                    |
| Financial info                                                                                                         | No payments (SPEC §16: not commercial at launch).                                                                                                                                                                        |
| Health and fitness                                                                                                     | None.                                                                                                                                                                                                                    |
| Messages (emails, SMS, other in-app messages)                                                                          | No chat. On Android, notification access is used only to reach media sessions; the listener's notification callbacks are empty and no notification content is read or stored (`EarshotNotificationListener`).            |
| Photos and videos, Audio files, Files and docs, Calendar, Contacts                                                     | None. No microphone, storage, contacts or calendar permission.                                                                                                                                                           |
| Web browsing                                                                                                           | None.                                                                                                                                                                                                                    |
| App activity → Installed apps                                                                                          | Earshot checks which allowlisted music apps are installed to show the "Allowed apps" setting. This stays on the phone and is never sent.                                                                                 |
| App activity → In-app search history                                                                                   | None. "Open in" builds a search link that the user's own music app opens; Earshot does not send it to its server.                                                                                                        |
| App info and performance → Crash logs, Diagnostics                                                                     | No crash reporting (SPEC §16 default) and no analytics SDK.                                                                                                                                                              |
| Bluetooth name of the phone                                                                                            | Earshot never reads, sends or shows it.                                                                                                                                                                                  |

## 3. Sharing (transfer to third parties)

| Recipient                            | Data                                                                                                                                                                        | Declare as "shared"?                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hosting provider [TO DECIDE: name]   | Everything stored server-side                                                                                                                                               | **No**: a service provider processing data on the developer's behalf is exempt.                                                                                                                                                                                                                                 |
| People nearby                        | The song currently playing, as catalogue text and cover, with no identifier of the sender                                                                                   | [TO DECIDE: Google exempts transfers the user initiates and reasonably expects. Sharing is switched on explicitly, is the purpose of the app and is explained in onboarding, so the proposed answer is **not shared**. A cautious alternative is to declare App activity as shared, purpose App functionality.] |
| MusicBrainz (MetaBrainz Foundation)  | From the server: title and artist of a song, with no device or user information                                                                                             | **No**: the request carries no user data that can be linked to a person (anonymous catalogue query from the server's address).                                                                                                                                                                                  |
| Cover Art Archive / Internet Archive | The phone downloads cover images directly, so these services receive the phone's IP address and the image URL requested                                                     | [TO DECIDE: Earshot does not send them user data, but the request exposes the IP address. Proposed: not declared as shared, and disclosed in the privacy policy. Reconsider if the reviewer treats IP address as shared data, or build the cover proxy of SPEC §15.]                                            |
| Google Play Integrity                | [TO DECIDE, only if attestation is on at launch: the integrity verdict request goes from the phone to Google, and the token is checked once by the backend and not stored.] | Not shared by the developer: processed by Google under its own terms.                                                                                                                                                                                                                                           |

## 4. IP addresses

- The backend reads the client IP address only to rate-limit registrations (10 per hour per IP);
  the counter is in memory and the address is never stored in the database or in application logs
  (SPEC §7, §8; `apps/backend/test/logs.test.ts` checks the logs).
- The hosting provider's access logs hold IP addresses for at most 7 days (SPEC §14).
- [TO DECIDE: Google treats IP addresses used to infer location as "Approximate location". Earshot
  never derives location from them, so the proposed answer is not to declare location. Confirm
  with the reviewer.]

## 5. Other App content declarations

| Declaration                                                | Proposed answer                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Privacy policy URL                                         | [TO DECIDE: published URL of `docs/PRIVACY_POLICY_DRAFT.md` after review. Also set it in the app (`privacyPolicyUrl`).]                                                                                                                                                                                                  |
| Ads                                                        | No ads.                                                                                                                                                                                                                                                                                                                  |
| App access                                                 | All functionality is available without special access; no login. Explain that a second phone is needed to see an exchange (see `docs/APP_REVIEW_NOTES.md`, Google Play part).                                                                                                                                            |
| Target audience and content                                | 16 and over [TO DECIDE: matches the minimum age; Play age groups are 13–15, 16–17, 18+]. Not designed for children.                                                                                                                                                                                                      |
| Content rating (IARC questionnaire)                        | Users interact: **yes** (users nearby see the song playing and can send one of five fixed reactions; no free text, no chat, no images from users). Shares user's location: **no**. Digital purchases: **no**. Song titles from the public music catalogue may contain explicit words. [TO DECIDE: the resulting rating.] |
| News app, COVID-19, Government, Financial features, Health | No.                                                                                                                                                                                                                                                                                                                      |
| Data safety                                                | This file, sections 1–4.                                                                                                                                                                                                                                                                                                 |

## 6. Permissions as declared in the Android manifest

From `apps/mobile/plugins/withEarshotAndroidManifest.js`, `apps/mobile/app.config.ts` and the
module manifests under `apps/mobile/modules/*/android/src/main/`:

| Permission                                                                                                          | Why                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BLUETOOTH_SCAN` (`neverForLocation`)                                                                               | Find nearby phones running Earshot. Never used to derive location.                                                                                                                                                                                                             |
| `BLUETOOTH_ADVERTISE`                                                                                               | Broadcast the phone's random code.                                                                                                                                                                                                                                             |
| `BLUETOOTH_CONNECT`                                                                                                 | Short connections to swap codes with iPhones.                                                                                                                                                                                                                                  |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CONNECTED_DEVICE`                                                         | Keep the sharing session running with the screen off (see §7).                                                                                                                                                                                                                 |
| `POST_NOTIFICATIONS`                                                                                                | The ongoing "sharing" notification and the local reactions notification. No push notifications.                                                                                                                                                                                |
| `INTERNET`                                                                                                          | Calls to the Earshot backend and cover image downloads.                                                                                                                                                                                                                        |
| `BIND_NOTIFICATION_LISTENER_SERVICE` (protects the service; the user grants notification access in system settings) | Read the media session of the allowlisted music apps (see §8).                                                                                                                                                                                                                 |
| Added by libraries: `ACCESS_NETWORK_STATE`, `VIBRATE`, `<package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`         | Library defaults (React Native / AndroidX). [TO DECIDE: confirm the final list on the **release** merged manifest; the debug manifest also has `SYSTEM_ALERT_WINDOW` (React Native dev overlay, debug only) and `ACCESS_LOCAL_NETWORK` — check whether it remains in release.] |

Not requested: any location permission, `RECEIVE_BOOT_COMPLETED`, `RECORD_AUDIO`, `READ_CONTACTS`,
storage, biometrics (`blockedPermissions` in `app.config.ts`; the CI manifest check fails on
location, boot, audio and contacts permissions). The `<queries>` block lists the eight allowlisted
music packages only, not `QUERY_ALL_PACKAGES`.

## 7. Foreground service declaration (Play Console → App content → Foreground service permissions)

**Type:** `connectedDevice` (`FOREGROUND_SERVICE_CONNECTED_DEVICE`).

**Text for the declaration (proposed):**

> Earshot lets people who choose to "go on air" see the song being played on phones nearby. While
> a sharing session is on, the app must keep Bluetooth Low Energy advertising, scanning and short
> GATT connections to nearby phones running even when the screen is off, because people pass by
> while the phone is in a pocket. The foreground service of type `connectedDevice` holds these
> Bluetooth operations.
>
> The service starts only when the user taps "Go on air" inside the app, after the Nearby devices
> permission is granted. It never starts at boot or from the background. It stops when the user
> taps Stop (in the app or in the notification) or when the session timer the user chose ends (1, 3
> or 8 hours, or until turned off). An ongoing notification is
> shown for the whole session, with the current state ("Sharing: <title>" or "Waiting for music")
> and Pause and Stop actions.
>
> Stopping or deferring the work would break the core feature: a delayed job cannot answer a
> nearby phone that is in range for only a few seconds.

**Video:** Play Console asks for a link to a short video showing the feature and the notification.
[TO DECIDE: record it on a release build — go on air, lock the phone, show the notification with
Pause and Stop, show another phone catching the song, tap Stop. Upload it unlisted and paste the
link.]

## 8. Notification listener: disclosure and justification

Earshot declares `EarshotNotificationListener`, a `NotificationListenerService`. Android grants
access to other apps' media sessions (`MediaSessionManager.getActiveSessions`) only to an app with
an enabled notification listener, so the service exists only to unlock that access. Its
notification callbacks are empty.

**Prominent disclosure shown in the app before the system settings page opens** (SPEC §9; text in
`apps/mobile/src/ui/strings.ts`):

> Earshot uses notification access for one thing: reading the title and artist of music playing
> in the apps you choose. It does not read or store your notifications.

The user then taps "Open notification access" and enables Earshot in the system page. Onboarding
also says: "Earshot never reads your notifications and never uses your location."

**Justification text for Play review or a policy appeal (proposed):**

> Earshot's core feature is showing people nearby the song the user is playing, when the user
> turns sharing on. On Android, the only system API that tells an app which song another music app
> is playing is `MediaSessionManager.getActiveSessions()`, which requires an enabled
> NotificationListenerService. Earshot's listener does not implement any notification callback and
> never reads, stores or transmits notification content. It reads only the media metadata (title,
> artist, album, duration) and playback state of the music apps on a fixed allowlist (Spotify,
> YouTube Music, Apple Music, Deezer, Tidal, Amazon Music, SoundCloud, Qobuz) that the user left
> enabled in Settings → Allowed apps. The name of the music app never leaves the device. A
> prominent in-app disclosure is shown before the user is sent to the system settings page. Without
> this access the user can still see songs from people nearby but cannot share their own.

[TO DECIDE: SPEC §14 asks for this disclosure to be reviewed against Google Play's User Data policy
before launch. Check whether Play also requires a declaration for notification listener access at
submission time.]

## 9. Consistency check with SPEC §8 and §10

| SPEC rule                                                                                                   | Where it appears above |
| ----------------------------------------------------------------------------------------------------------- | ---------------------- |
| §8 retention periods (devices 180 days, tokens and plays 2 h, reactions and reach 30 days, reports 90 days) | §2.1                   |
| §10 rule 1, off means off                                                                                   | §2.1 "Optional" column |
| §10 rule 2, no identifier sent to another device                                                            | §3 "People nearby"     |
| §10 rule 4, no location, no IP stored                                                                       | §2.2, §4               |
| §10 rule 5, only allowlisted apps, source app not sent                                                      | §2.1, §8               |
| §10 rule 6, Bluetooth carries only version and token                                                        | §1 encryption answer   |
| §10 rule 9, Delete my data                                                                                  | §1 deletion answer     |
| §9 no analytics or advertising SDKs                                                                         | §2.2, §5               |
