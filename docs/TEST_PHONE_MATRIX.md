# Phone test matrix

Bluetooth cannot be tested on simulators or emulators (SPEC §13). This is the manual test run on
real phones. Record every result in the milestone's progress file as a table: step or row, result,
time, notes.

## Setup (once per session)

1. All phones on the same Wi-Fi as the Mac.
2. Start the backend on the Mac: `pnpm run dev`. Find the Mac's address:
   `ipconfig getifaddr en0` (for example `192.168.1.99`).
3. Build and install the development build on each phone, with the backend address:
   - Android (USB debugging on): `EARSHOT_API_URL=http://192.168.1.99:8080 pnpm run android -- --device`
   - iPhone (Developer Mode on, signed in to Xcode): `EARSHOT_API_URL=http://192.168.1.99:8080 pnpm run ios -- --device`
4. On each phone open the app, tap **Diagnostics**, then:
   1. **Register this device** (once).
   2. **Start sharing (3 h)**. Accept the Nearby devices (Android) or Bluetooth (iPhone) prompt.
   3. **Publish test track**. Check "Published" shows "Earshot test track" and "Advertising" is
      `true`.
5. When another phone is found, its track appears under **Resolved catches** as
   "Earshot test track — Diagnostics (android)" or "(ios)". That moment is the result to time.

Useful readouts on Diagnostics: `Current token`, `Queue (native)`, `Pending (resolve)`, `Last wake`
(iPhone), and the counters `scanResults`, `connectAttempts`, `connectSuccesses`, `readsServed`,
`hellosReceived`, `sightingsQueued`.

Between rows, tap **Reset device (new tokens)** on both phones, then **Start sharing** and
**Publish test track** again. A phone resolves each token only once and tokens change only every
15 minutes, so without the reset a repeated row would find nothing new.

## Testing with one phone: the Mac as a peer

Without a second phone, the Mac can stand in for one: `tools/ble-peer` runs the app's own
`Sharing`/`tick()` and API client against the Mac's Bluetooth radio.

1. Backend running (`pnpm run dev`).
2. In a second terminal: `pnpm --filter @earshot/ble-peer start`. The first run builds the Swift part
   and macOS asks to allow Bluetooth. It registers a fresh device each run (new tokens), shares the
   test track "Diagnostics (mac)", and prints a timestamped line for every token it sees and every
   `CAUGHT` track. Ctrl+C stops it and deletes its device.
3. Set up the iPhone as above and place it near the Mac.

What the Mac can stand in for: an iPhone with Earshot **open** (it is always awake, and like iOS it
cannot put the token in its broadcast, so every exchange uses the connection path). It cannot stand
in for a locked phone or for an Android phone.

With one iPhone and the Mac, run these instead of rows 2–7 and record them as rows M1–M4:

| #   | iPhone state                      | iPhone finds Mac (time) | Mac finds iPhone (time) | Notes                                        |
| --- | --------------------------------- | ----------------------- | ----------------------- | -------------------------------------------- |
| M1  | open                              |                         |                         | target < 30 s (same as row 5)                |
| M2  | background (another app in front) |                         |                         |                                              |
| M3  | locked                            |                         |                         |                                              |
| M4  | locked, then unlocked after 5 min |                         |                         | does the iPhone's catch appear while locked? |

Steps 8, 9 (iPhone only), 10 and 12 work with the Mac too. Restart the peer between rows to get new
tokens, and tap **Reset device** on the iPhone.

## Part 1 (Milestone 2)

For each row: both phones sharing with the test track published, 5 m apart. Start a stopwatch when
the phones are in place (and locked, where the row says so). Record the time until each phone's
Diagnostics lists the other phone. Stop at 5 minutes and record "not found".

"Locked" means screen off with the app in the background. "Background" means another app in front,
screen on. "Open" means Earshot on screen.

| #   | Pair                  | State                             | A finds B (time) | B finds A (time) | Notes               |
| --- | --------------------- | --------------------------------- | ---------------- | ---------------- | ------------------- |
| 1   | Android A + Android B | both locked                       |                  |                  | target < 30 s       |
| 2   | Android + iPhone      | Android locked, iPhone open       |                  |                  | target < 30 s       |
| 3   | Android + iPhone      | Android locked, iPhone background |                  |                  |                     |
| 4   | Android + iPhone      | Android locked, iPhone locked     |                  |                  | target < 2 min      |
| 5   | iPhone A + iPhone B   | one open, one locked              |                  |                  | target < 30 s       |
| 6   | iPhone A + iPhone B   | both background                   |                  |                  | measured, no target |
| 7   | iPhone A + iPhone B   | both locked                       |                  |                  | measured, no target |

Then:

| #   | Step                                                                                              | Expected                                                                                  | Result |
| --- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------ |
| 8   | Wait for the next quarter-hour (:00, :15, :30, :45) with two phones sharing.                      | Each phone shows a new `Current token` and is caught again (a second catch appears).      |        |
| 9   | Turn Bluetooth off and on again on one Android phone and one iPhone, without opening the app.     | Sharing resumes: `Scanning` and `Advertising` return to `true`; the phone is found again. |        |
| 10  | Force-quit Earshot on an iPhone (swipe up in the app switcher) while sharing. Reopen it.          | Diagnostics shows "Sharing stopped because Earshot was closed from the app switcher."     |        |
| 11  | Repeat row 1 at 15 m, then through one interior wall.                                             | Record time, and the RSSI if a BLE scanner app shows it.                                  |        |
| 12  | With a BLE inspection app (for example nRF Connect) on a spare phone, connect to each test phone. | Record the Bluetooth name each phone exposes.                                             |        |

## Behaviours to confirm (SPEC §5)

Mark each as confirmed, not confirmed, or not tested, with notes.

| Behaviour                                                                                                                   | Result |
| --------------------------------------------------------------------------------------------------------------------------- | ------ |
| Android: with `neverForLocation`, Earshot's own packets are not filtered out (rows 1–4 work). If they are, stop and report. |        |
| Android: no scan start is ignored (counter `scanRestarts` grows every 25 min; scanning stays `true`).                       |        |
| Android: Headless JS keeps `tick()` running with the screen off (`Last tick` keeps updating while locked for 5 min).        |        |
| Android: the "Earshot is sharing" notification shows, and its Stop action ends sharing.                                     |        |
| iPhone: in the background, discovery is slower and each phone is reported once.                                             |        |
| iPhone: with the screen off, an Android phone is reached only through the connection path (`connectSuccesses` grows).       |        |
| iPhone: a Bluetooth wake fits in its few seconds (`Last wake` updates; catches appear while locked).                        |        |
| iPhone: after a force-quit, sharing stops and the app says so (row 10).                                                     |        |
| Both: the Bluetooth name a connecting device can read (row 12).                                                             |        |

## Part 2 (Milestone 3)

Real music instead of the test track. Same setup as above (backend `pnpm run dev`, development
builds with `EARSHOT_API_URL`), then on each phone:

1. Open the app (home screen "Nearby"). Under **Music access**:
   - Android: read the disclosure, tap **Open notification access**, switch Earshot on, come back.
   - iPhone: tap **Allow Apple Music access** and accept.
2. Android: **Settings** (top right) lists the music apps; leave Spotify and YouTube Music on.
3. Choose **3 h** and tap **Start sharing**. Accept the Nearby devices / Bluetooth prompt.
4. A track found from another phone appears under **Heard nearby** with title and artist. That
   moment is the result to time. Diagnostics still shows `Now playing` (idle, candidate,
   published, paused) and `Advertising`.

Use **Reset device (new tokens)** in Diagnostics between steps when a step needs a fresh catch;
after a reset, start sharing again from the home screen.

| #   | Step                                                                                                                                          | Expected                                                                                                           | Result (time) | Notes |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------- | ----- |
| 13  | Android A plays a track in **Spotify**. Other phones sharing nearby, Android B locked, iPhone open.                                           | Home on A shows "Now sharing: <title>" after about 10 s. Each other phone lists title and artist. Time against §3. |               |       |
| 14  | Repeat 13 with **YouTube Music**.                                                                                                             | Same.                                                                                                              |               |       |
| 15  | An iPhone plays a track in **Apple Music** (Earshot in the background, then locked).                                                          | The other phones list it. Time against §3.                                                                         |               |       |
| 16  | On a sharing phone, pause the music for **90 s**.                                                                                             | During the first 60 s home says "Paused…" and Diagnostics `Advertising` is `true`; after 60 s it is `false`.       |               |       |
| 17  | Locked iPhone with Apple Music: skip to the next track from the lock screen. A nearby Android phone is sharing.                               | After their next exchange the Android phone lists the new track.                                                   |               |       |
| 18  | Turn off Wi-Fi and mobile data on phone A. Phone B plays a new track nearby. Wait 10 minutes, then restore A's network and open Earshot.      | Phone A lists B's track.                                                                                           |               |       |
| 19  | Battery: charge to at least 80 %, close other apps, share for 1 hour with music playing and another phone nearby. One phone of each platform. | Record the level before and after. Target under 4 % per hour.                                                      |               |       |
| 20  | Android: in Settings switch Spotify off, play in Spotify.                                                                                     | Nothing is shared ("Waiting for music"). Switch it back on: sharing resumes.                                       |               |       |
| 21  | Turn off Earshot's notification access (Android) or Apple Music access (iPhone, in Settings) while sharing.                                   | Sharing stops; home says "Sharing stopped because music access was turned off."                                    |               |       |
| 22  | Android: play a podcast or a video in an app that is not on the list (for example Chrome).                                                    | Nothing is shared.                                                                                                 |               |       |
