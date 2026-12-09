# App Store: privacy answers and age rating

> **Draft answers** for App Store Connect → App Privacy, from `docs/SPEC.md` §8–§10 and the code on
> branch `m5-catalogue-app`. The owner enters them and a qualified person reviews them (SPEC §14).
> Interpretations are marked `[TO DECIDE: …]`. Keep this file in step with
> `docs/PRIVACY_POLICY_DRAFT.md` and `docs/PLAY_DATA_SAFETY.md`.

## 1. Data collection

**Do you or your third-party partners collect data from this app?** **Yes.**

"Collect" in Apple's sense means transmitted off the device and kept longer than needed to serve
the request in real time. Earshot contains no third-party SDK that collects data: no analytics, no
advertising, no crash reporting (SPEC §9, §16).

### Linked to the user?

Earshot has no account, name, email or phone number. The server does, however, store data against
a random **install identifier** (`devices.id`), and Apple counts data tied to a device-level
identifier as linked unless it is de-identified. The proposed answer is therefore **linked to the
user** for each type below, the cautious reading. [TO DECIDE: the reviewer may decide that the
install id is not linked to identity, which would move every row to "Not linked to you".]

### Used for tracking?

**No, for every type.** Earshot does not combine its data with data from other companies' apps,
websites or offline sources, does not share it with data brokers, and has no advertising. The app
does not request App Tracking Transparency permission and does not read the advertising identifier.

## 2. Data types

| Apple category → type                                                                                 | What Earshot sends                                                                                                                                                                                           | Collected | Linked to user | Tracking | Purposes          |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | -------------- | -------- | ----------------- |
| **Identifiers → Device ID**                                                                           | A random install id created by the server, and a secret the phone presents on each call (server stores its SHA-256 hash). Not the IDFV, not the IDFA. Kept until "Delete my data" or 180 days without a call | Yes       | Yes            | No       | App Functionality |
| **Usage Data → Other Usage Data** [TO DECIDE: or **Other Data**; Apple has no "media listening" type] | While sharing is on: title, artist, album and duration of the song playing in Apple Music. Kept 2 hours after the song ends                                                                                  | Yes       | Yes            | No       | App Functionality |
| **Usage Data → Product Interaction**                                                                  | Reactions (one of five fixed kinds, stored against the receiver only, 30 days), blocks (until either install is deleted), daily reach count (30 days)                                                        | Yes       | Yes            | No       | App Functionality |
| **User Content → Other User Content** [TO DECIDE: or include in Product Interaction]                  | Reports: song title and artist with a fixed reason (`offensive`, `not_music`, `other`), kept 90 days, unlinked from installs when either is deleted                                                          | Yes       | Yes            | No       | App Functionality |
| **Diagnostics → Other Diagnostic Data** [TO DECIDE: optional; Apple may not consider it user data]    | Platform and app version, sent once at registration                                                                                                                                                          | Yes       | Yes            | No       | App Functionality |

### Not collected

| Apple category                                                                                      | Why not                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info (name, email, phone, address)                                                          | No account.                                                                                                                                                      |
| Health and Fitness, Financial Info, Purchases                                                       | None. No payments.                                                                                                                                               |
| Location (precise, coarse)                                                                          | No location permission or usage key; the CI Info.plist check fails on any location key. IP addresses are not stored in the database or application logs. See §3. |
| Sensitive Info                                                                                      | Not requested. [TO DECIDE: whether listening habits could reveal sensitive information; see the privacy policy's reviewer questions.]                            |
| Contacts, Emails or Text Messages, Photos or Videos, Audio Data, Gameplay Content, Customer Support | None. No chat, no free text, no microphone, no photo library.                                                                                                    |
| Browsing History, Search History                                                                    | None. "Open in" links open the user's own music app; nothing is sent to Earshot.                                                                                 |
| Diagnostics → Crash Data, Performance Data                                                          | No crash reporting or analytics.                                                                                                                                 |
| Advertising Data                                                                                    | No ads.                                                                                                                                                          |
| Bluetooth name of the phone                                                                         | Earshot never reads, sends or shows it.                                                                                                                          |

## 3. Third parties and IP addresses

- **Hosting provider** [TO DECIDE: name] processes the server data on Earshot's behalf; its access
  logs hold IP addresses for at most 7 days (SPEC §14). Apple counts data collected by a provider
  for the developer as collected by the developer; the IP address is used only for the registration
  rate limit, held in memory, and not stored by Earshot.
- **MusicBrainz**: the server sends a song title and artist, with no user or device information.
- **Cover Art Archive / Internet Archive**: the iPhone loads cover images directly, so these
  services see the phone's IP address. Earshot does not send them any data about the user.
  Disclose in the privacy policy. [TO DECIDE: Apple's form has no field for this; a cover proxy
  (SPEC §15) would remove it.]
- **Apple App Attest** [TO DECIDE, only if attestation is on at launch]: the attestation is created
  by iOS and checked once by the backend; nothing is stored.

## 4. Permissions shown on iPhone

From `apps/mobile/app.config.ts`:

| Key                                   | Text shown to the user                                                                                                                                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NSBluetoothAlwaysUsageDescription`   | "Earshot uses Bluetooth to swap an anonymous code with people nearby."                                                                                                                                    |
| `NSAppleMusicUsageDescription`        | "Earshot reads the title and artist of the song playing in Apple Music so people nearby can see it while sharing is on."                                                                                  |
| Notifications (requested at run time) | Local notifications only, for reactions received (SPEC §9 also asks for one when a session ends; not built yet, see `docs/progress/M6-docs.md`). No push notifications; no `aps-environment` entitlement. |
| `UIBackgroundModes`                   | `bluetooth-central`, `bluetooth-peripheral` (explained in `docs/APP_REVIEW_NOTES.md`)                                                                                                                     |

No location key, no `NSFaceIDUsageDescription` (removed by `plugins/withoutBiometrics.js`), no
tracking prompt, no photo library, no microphone, no contacts.

Media library access (`MPMediaLibrary`) is used only to read the now-playing item of the system
music player (`MPMusicPlayerController.systemMusicPlayer`). Earshot does not read the user's
library, playlists or listening history.

## 5. Privacy policy and choices

| Field                                 | Answer                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| Privacy Policy URL                    | [TO DECIDE: published URL after review; also set `privacyPolicyUrl` in the app config] |
| User Privacy Choices URL (optional)   | [TO DECIDE: may point to the policy section "Your choices and rights"]                 |
| Account deletion (Guideline 5.1.1(v)) | No accounts. In-app "Delete my data" deletes the server record anyway.                 |

## 6. Age rating

App Store Connect → Age Rating questionnaire. Proposed answers:

| Question                                                                                                                                                         | Answer                                                                                                                                                                                                                | Note                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Cartoon or fantasy violence, realistic violence, horror, gambling, contests, medical information, alcohol/tobacco/drugs, sexual content or nudity, mature themes | None                                                                                                                                                                                                                  |                                                                                                                                          |
| Profanity or crude humour                                                                                                                                        | **Infrequent/Mild** [TO DECIDE]                                                                                                                                                                                       | Song titles and artists come from the public MusicBrainz catalogue and can contain explicit words. Earshot shows no text typed by users. |
| Unrestricted web access                                                                                                                                          | No                                                                                                                                                                                                                    | "Open in" hands a search link to the user's music app or browser; there is no in-app browser.                                            |
| User-generated content / messaging / chat                                                                                                                        | No chat or free text. Users nearby see the song another user plays and can send one of five fixed reactions; there is a block and a report action on every catch. [TO DECIDE: how the questionnaire classifies this.] |
| Made for kids                                                                                                                                                    | No                                                                                                                                                                                                                    |

**Rating to select.** Earshot's minimum age is **16** (SPEC §16 default, `MINIMUM_AGE` in
`packages/protocol`, checked in onboarding). If the questionnaire offers an override or a higher
rating, choose **16+** so the store rating matches the in-app age gate. [TO DECIDE: confirm with the
reviewer and the minimum age decided for each country.]

## 7. Consistency check with SPEC §8 and §10

| SPEC rule                                        | Where it appears above                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------- |
| §8 retention periods                             | §2                                                                          |
| §10 rule 2, no identifier sent to another device | Only the server holds the install id; it is never returned to another phone |
| §10 rule 4, no location, no IP stored            | §2 "Not collected", §3                                                      |
| §10 rule 5, Apple Music only on iPhone           | §2, §4                                                                      |
| §10 rule 9, Delete my data                       | §5                                                                          |
| §9 no analytics or advertising SDKs              | §1                                                                          |
