# Notes for App Review and Google Play review

> **Draft.** The owner pastes the Apple part into App Store Connect → App Review Information →
> Notes, and uses the Google part for Play Console (App access, declarations, and any policy
> question). SPEC §14 makes writing and submitting them a human task; this draft is the starting
> point. Placeholders are marked `[TO DECIDE: …]`.

## Apple App Review

### Text to paste into "Notes" (proposed)

> **What Earshot does.** Earshot shows people near each other what music they are playing, only
> while the user chooses to be "on air". There is no account, no location, no chat. Phones find
> each other over Bluetooth Low Energy and swap a random code that changes every 15 minutes; our
> server turns a code into a song title and never reveals who is behind it.
>
> **Why Bluetooth runs in the background (UIBackgroundModes `bluetooth-central` and
> `bluetooth-peripheral`).** People pass each other on the street with their phones locked in a
> pocket. While the user is on air, Earshot:
>
> - acts as a peripheral: it hosts one GATT service with two characteristics. A nearby phone reads
>   the current random code and may write its own code. Each read is answered with the code for the
>   current 15-minute period, so iOS must wake the app to answer;
> - acts as a central: it scans **only** for Earshot's own service UUID, connects briefly (8-second
>   timeout, at most 6 attempts per minute) to read a code, then disconnects.
>
> Both Core Bluetooth managers are created with restoration identifiers so iOS can relaunch the app
> for these Bluetooth events. Each wake does a few seconds of work: answer the read, refresh the
> song being shared, and look up codes received. Nothing runs in the background when the user is
> off air: the managers are created only while a session is active, and the session ends at the
> time the user chose (1, 3 or 8 hours, or until turned off). The app never uses location and has
> no location usage key.
>
> **Why Earshot reads Apple Music playback (NSAppleMusicUsageDescription).** To share the song
> the user is playing, Earshot reads the title, artist, album and duration of the now-playing item
> of `MPMusicPlayerController.systemMusicPlayer`, after the user grants media library access. It
> does not read the user's library, playlists or history. The app tells users on iPhone that only
> Apple Music can be shared.
>
> **How to test with one iPhone.**
>
> 1. Open Earshot, read the Welcome screen, confirm you are 16 or over.
> 2. Allow Bluetooth, then allow Apple Music access, then notifications.
> 3. Choose a duration and tap "Go on air".
> 4. Open the Music app and play a well-known song (for example a current chart hit). Return to
>    Earshot. After about 10 seconds the strip "You are broadcasting" shows the song: this is the
>    Apple Music reading and the publish to our server.
> 5. Lock the phone for a minute, unlock it: the session is still on air. Tap the "On air" pill to
>    stop; the app then stops all Bluetooth activity.
> 6. Settings → "Delete my data" removes everything on our server and returns to the Welcome
>    screen.
>
> Seeing another person's song needs a second phone with Earshot on air within Bluetooth range: an
> iPhone or an Android phone. If you have a second device, install Earshot on it, go on air on
> both, and play a song on one: the other shows it on its dial within about 30 seconds while
> Earshot is open. A video of two phones exchanging songs, including with one phone locked, is
> here: [TO DECIDE: unlisted video link].
>
> Songs are matched against the public MusicBrainz catalogue; a very obscure track may show "not
> shared" with the reason "not in the catalogue". That is expected.
>
> No login is needed. Contact during review: [TO DECIDE: name, phone, email].

### Points a reviewer may raise, and the answer

| Topic                                                          | Answer                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guideline 2.5.4 (background modes used only for their purpose) | Bluetooth background modes serve the core feature, only during a session the user started, ending at a time the user chose. No audio, location or VoIP mode is declared.                                                                                                                          |
| Guideline 5.1.1 (data collection)                              | No account. Only song text and a random install id are sent; see `docs/APP_STORE_PRIVACY.md`. In-app "Delete my data". Privacy policy URL: [TO DECIDE].                                                                                                                                           |
| Guideline 5.1.2 (data use and sharing)                         | People nearby see a song, never an identity; the install id is never sent to another device (SPEC §10 rule 2). No tracking.                                                                                                                                                                       |
| Guideline 1.2 (user-generated content)                         | No free text. Reactions are five fixed kinds. Song text shown to others comes from the MusicBrainz catalogue, not from users. Every catch has Hide, Block and Report. Reports are reviewed by [TO DECIDE: who and how; there is no moderation tool yet, reports sit in the database for 90 days]. |
| Guideline 4.2 (minimum functionality)                          | The app needs other users nearby by nature; the single-device test path above shows the sharing side, and the video shows the exchange.                                                                                                                                                           |
| Bluetooth name                                                 | The app never reads the phone's Bluetooth name; onboarding suggests renaming the phone if it contains the owner's name, because any device that connects can read it.                                                                                                                             |
| Force-quit                                                     | If the user force-quits the app, iOS stops relaunching it for Bluetooth events and sharing ends; the app says so on the next open.                                                                                                                                                                |

### Developer test path (not for reviewers)

`tools/ble-peer` lets a Mac act as a second Earshot phone (an iPhone with the app open) against a
**local development backend**, see `docs/TEST_PHONE_MATRIX.md` "Testing with one phone". It needs
the repository, Xcode tools and a Mac near the phone, so it is not something to give App Review.
It is the developers' way to rehearse the review steps above before submitting, and to record the
review video with one phone. [TO DECIDE: if a reviewer asks for a live peer, a team member can
run a release build on a second device; the Mac peer cannot talk to the production backend unless
pointed at it with `EARSHOT_API_URL`, which is not recommended.]

## Google Play review

### App access (Play Console → App content → App access)

> All functionality is available without an account or credentials. To see another user's song,
> two devices running Earshot must be on air within Bluetooth range (a second Android phone or an
> iPhone). On a single device you can go on air, grant notification access after the in-app
> disclosure, play a song in Spotify, YouTube Music or another listed app, and see the "You are
> broadcasting" strip and the ongoing notification with Pause and Stop. A video of two phones
> exchanging songs: [TO DECIDE: link].

### Foreground service `connectedDevice`

Declaration text and video requirement: `docs/PLAY_DATA_SAFETY.md` §7.

### Notification listener

Prominent disclosure and justification text: `docs/PLAY_DATA_SAFETY.md` §8.

### Test steps for a reviewer with one Android phone

1. Install, open Earshot, read the Welcome screen, confirm you are 16 or over.
2. Allow "Nearby devices". Read the disclosure, tap "Open notification access", enable Earshot,
   return. Allow notifications.
3. In Allowed apps, keep Spotify (or another listed app you have) enabled.
4. Choose a duration, tap "Go on air". The ongoing notification "Sharing" appears.
5. Play a well-known song in Spotify. After about 10 seconds the app and the notification show the
   song.
6. Lock the phone: the notification stays, with Pause and Stop. Tap Stop: the notification goes
   away and Bluetooth activity stops.
7. Settings → "Delete my data".

### Policy points

| Policy                                                 | Answer                                                                                                                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permissions and APIs that access sensitive information | No location (`BLUETOOTH_SCAN` with `neverForLocation`), no `QUERY_ALL_PACKAGES` (a `<queries>` list of eight music apps), no SMS, call log, contacts, storage or accessibility service. |
| User Data policy: prominent disclosure                 | Shown before the notification-access settings page; text in `docs/PLAY_DATA_SAFETY.md` §8.                                                                                              |
| Foreground services                                    | Started only from a user action in the app, never at boot; visible notification with Stop.                                                                                              |
| Target API                                             | Android 16 (API 36), minimum Android 12 (API 31).                                                                                                                                       |
| Families                                               | Not for children; 16 and over.                                                                                                                                                          |
