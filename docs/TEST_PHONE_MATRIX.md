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

Written when Milestone 3 starts.
