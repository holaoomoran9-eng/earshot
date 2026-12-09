# Human to-do

Tasks only a person can do (SPEC §14), plus the "Human" checks of each milestone. The agent adds
exact steps and the expected result; tick each box and report the result back.

## Machine setup (SPEC §2)

Done by the agent on this Mac on 2026-12-09 (reverse with `brew uninstall` if unwanted):
pnpm 12 in `~/.local/bin`, `openjdk@21` and `android-commandlinetools` via Homebrew, Android SDK
(platform-tools, platforms 36 and 37, build-tools 36) in `~/Library/Android/sdk`.

- [x] Add to `~/.zshrc` so the tools are found in every shell:

  ```sh
  export PATH="$HOME/.local/bin:$PATH"
  export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
  export ANDROID_HOME=$HOME/Library/Android/sdk
  export PATH="$ANDROID_HOME/platform-tools:$PATH"
  ```

- [x] Install **Xcode** from the App Store (only the Command Line Tools are installed; iPhone builds
      and XCTest need full Xcode), then `sudo xcode-select -s /Applications/Xcode.app` and install an
      iOS simulator runtime.
- [x] Install CocoaPods if `expo prebuild --platform ios` asks for it.
- [ ] Join the Apple Developer Program and register the test iPhones.
- [ ] Have the test phones ready: two iPhones and two Android 12+ phones.
- [ ] Settle the decisions in SPEC §16 or accept their defaults. Also choose the final app
      identifiers; the placeholder is `com.earshot.app` on both platforms (`apps/mobile/app.config.ts`).

## M0 checks

- [x] **Bootstrap**: from a clean clone run `pnpm run bootstrap` then `pnpm run check`.
      Expected: PostgreSQL starts in Docker (databases `earshot` and `earshot_test`), "No migrations
      yet." is printed twice, and every check passes ending with "✓ Manifest check passed".
- [x] **check:ios** (on the Mac, after installing Xcode): `pnpm run check:ios`.
      Expected: both Swift packages report their tests passed, the simulator build succeeds, and
      "✓ Info.plist check passed (no location keys)." is printed.
- [ ] **iPhone development build**: connect an iPhone, then `pnpm run ios -- --device`.
      Expected: the app installs and opens on "Nearby".
- [ ] **Diagnostics on both platforms**: on one Android phone (`pnpm run android -- --device`) and
      one iPhone, open the app, tap "Diagnostics".
      Expected: "Radio module: pong:earshot-radio:android" (or `:ios`) and
      "Now-playing module: pong:earshot-now-playing:android" (or `:ios`).
- [ ] **CI `ios` job**: GitHub cancelled it twice because no macOS runner was assigned. Re-run it
      (`gh run rerun <id> --failed`) and, if it keeps failing, check the account's macOS minutes.
      Private repositories use macOS minutes at a 10× rate on the free plan.

## Design decisions (before M4)

Decided by the owner on 2026-12-09: follow the design **without the Tape tab** (no photo-library
permission). Dial and Echoes tabs and the In sync screen come from the design. Week bars are built
from daily totals kept on the phone, so the API does not change. Screens the design does not cover
(Open in sheet; hide, block and report; Settings; onboarding steps 2–4; home error states) are
built plainly from the design tokens.

## M2 checks (risk gate)

- [ ] Run part 1 of `docs/TEST_PHONE_MATRIX.md` (setup steps at the top) and send the filled tables.
      Needs at least one Android phone (Android 12+) and one iPhone; rows 1 and 5–7 need two of the
      same platform.
- [x] Gate decision: owner reported the tests passed and chose to continue (2026-12-09).
- [ ] Paste the filled part 1 tables into `docs/progress/M2.md` for the record.

## M3 checks (product gate)

Steps in `docs/TEST_PHONE_MATRIX.md` part 2 (rows 13–22). Record the table in
`docs/progress/M3.md`.

- [ ] Rows 13–15: Spotify and YouTube Music on Android, Apple Music on iPhone; the other phones list
      title and artist. Record times against SPEC §3.
- [ ] Row 16: pausing for more than 60 seconds stops that phone's broadcast.
- [ ] Row 17: a locked iPhone changes track in Apple Music; a nearby Android phone shows the new
      track after their next exchange.
- [ ] Row 18: a phone with no network for 10 minutes shows the track after reconnecting.
- [ ] Row 19: battery use over one hour of sharing, one phone of each platform.
- [ ] Gate: use it for a day on both platforms and confirm the product is worth finishing.

## M5 (catalogue matching)

- [ ] Choose a real contact (email or URL) for `MB_USER_AGENT` on staging and production, in the
      form `Earshot/<version> ( <contact> )`. MusicBrainz may block anonymous clients.
- [ ] If Earshot will earn money, ask the MetaBrainz Foundation about commercial use (SPEC §14).
- [ ] After the app side of M5: play 20 popular tracks on the test phones against a backend with
      `CATALOG_MODE=musicbrainz`; each is matched and shows cover art. Record misses in
      `docs/progress/M5.md`.

## M4 checks

Build fresh development builds (`EARSHOT_API_URL=http://<mac>:8080 pnpm run android -- --device`,
same with `ios`). Uninstall the old build first so onboarding runs.

- [ ] **Onboarding, both platforms:** Welcome → age → Bluetooth → music access (Android: the
      disclosure, then the notification-access page; iPhone: the Apple Music prompt) →
      notifications → Done. Expected: you land on Radio silence; nothing asked for location.
- [ ] **Go on air** (3 h) on an iPhone and an Android phone 5 m apart, music playing on both.
      Expected: each phone's dial gets a marker and the hero shows the other's track.
- [ ] **Reaction:** on one phone tap an echo (e.g. Fire). Expected: the button stays filled; within
      5 minutes the other phone's Echoes tab lists "Someone nearby sent Fire" and a notification
      appears (at most one per 10 minutes).
- [ ] **Open in:** on each platform, open a catch with "Open in my music app" and try Spotify,
      YouTube Music, Apple Music, Deezer and Copy. Expected: each opens that app's search for
      "artist title" (or its web page when the app is not installed). Record any that fail.
- [ ] **Pause:** Android: Pause from the notification, then Resume. Both: the dial's PAUSE, then
      the PAUSED pill. Expected: Diagnostics shows `Scanning` and `Advertising` false while paused.
- [ ] **Largest font size:** set the system font to the largest size and check that the dial,
      silence and Echoes screens scroll and nothing is cut off.
- [ ] **Delete my data** from Settings. Expected: back to Welcome; a new registration on restart.

## Design questions (M4)

- [ ] **Light theme:** SPEC §9 asks for light and dark themes; the design has only the dark palette.
      Keep dark only, or provide light tokens?
- [ ] Screens built plainly from the tokens because no design exists yet: catch sheet (Open in,
      Copy, hide, block, report), onboarding steps 2–4, Settings, allowed apps, licences, the
      home-screen notices, and the in-app PAUSE control. Provide designs or accept them.
- [ ] With the Tape tab dropped, catches older than today are kept (history length) but not shown
      anywhere. Accept, or add a plain history list?
- [ ] Set `privacyPolicyUrl` in `app.config.ts` `extra` once the policy is published (M6); the
      Settings row is disabled until then.
