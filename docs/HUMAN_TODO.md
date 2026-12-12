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
permission). Changed 2026-12-12: the Tape tab is built, and its export goes through the system share
sheet instead of the photo library, so there is still no photo-library permission. Dial and Echoes tabs and the In sync screen come from the design. Week bars are built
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
- [ ] Catches older than today are kept (history length) but not shown anywhere: the Tape tab
      shows today only. Accept, or add a plain history list?
- [ ] Set `privacyPolicyUrl` in `app.config.ts` `extra` once the policy is published (M6); the
      Settings row is disabled until then.

## M6 (launch hardening)

Release builds (from `docs/progress/M6-release.md`):

- [x] Create the Expo/EAS account and run `eas init` in `apps/mobile`; commit the `projectId` it
      writes (not a secret). Done 2026-12-11: `@holaaomoran/earshot`.
- [x] Set `EARSHOT_API_URL` (https) for the EAS `preview` and `production` builds: set in
      `eas.json` to the Render test backend (2026-12-11). Change it when production hosting exists.
- [ ] Android signing: let EAS create the upload key on the first production build, or create one
      with `keytool` outside the repository and use the `EARSHOT_UPLOAD_*` variables. Enrol in
      Play App Signing.
- [ ] Choose the final app identifiers (placeholder `com.earshot.app`), create the Play Console app
      and upload the first bundle to internal testing by hand; add a Play service-account JSON for
      `eas submit`.
- [ ] Apple: App Store Connect record, EAS-managed distribution certificate and profile; give
      `ascAppId` and the team to `eas submit`.
- [ ] Gate: `eas build --profile production --platform all`, upload to TestFlight and Play internal
      testing, then rerun the phone matrix and the battery run on those builds.

Attestation (from `docs/progress/M6-backend.md`):

- [ ] Play Integrity: link a Google Cloud project in Play Console, enable the Play Integrity API,
      create a service account allowed to decode tokens; set `PLAY_INTEGRITY_SERVICE_ACCOUNT` (base64
      JSON, secret) and `PLAY_INTEGRITY_PACKAGE_NAME`.
- [ ] App Attest: enable the capability on the App ID; set `APP_ATTEST_APP_ID`
      (`<TeamID>.<bundle id>`) and `APP_ATTEST_ENVIRONMENT=production`.
- [ ] Turn `ATTESTATION_REQUIRED=true` on only after the app sends attestations (not built yet) and
      one real token from each platform has passed.
- [ ] Optional: rerun `pnpm run loadtest` on a quiet machine and record it.

Privacy and stores (from `docs/progress/M6-docs.md`):

- [ ] Qualified review of `docs/PRIVACY_POLICY_DRAFT.md`, `docs/PLAY_DATA_SAFETY.md`,
      `docs/APP_STORE_PRIVACY.md` and the age rating; fill every `[TO DECIDE]` (legal entity,
      contact, legal bases, host and region, DPIA, minimum age per country, access requests).
- [ ] Publish the policy and set its URL in `privacyPolicyUrl` (app config `extra`), Play Console
      and App Store Connect.
- [ ] Record an unlisted video of two phones exchanging songs, one locked, for the Play
      `connectedDevice` declaration and App Review.
- [ ] Store fields: review contact, support and marketing URLs, copyright, categories; icon,
      screenshots and the Play feature graphic (sizes in `docs/STORE_LISTING.md`).
- [ ] Decide who reviews reports, and with what tool (they are kept 90 days).
- [ ] Decide on backups: Android `allowBackup` is on and iOS backs up app files, so catch history
      can reach Google/iCloud backups. Turn backups off for Earshot's data?
- [ ] Decide whether to build the cover-art proxy (SPEC §15) before launch, or keep the disclosure
      that phones load covers from the Cover Art Archive directly (it sees their IP address).
- [ ] Before filling Play Console, check the permission list of the **release** merged manifest
      (`pnpm run check:release` prints it; 10 permissions, no location, at the last run).

## Branding: Vice Versa (2026-12-12)

The brand kit is in `docs/brand/`. The app's visible name, icons, splash and copy now say "Vice
Versa"; code identifiers, the bundle id and the Expo slug still say "earshot".

- [ ] Clear the name: the brand README found a "Viceversa" social app and a Shopify app. Check App
      Store Connect, Google Play and the trademark registers before release.
- [ ] Red as a brand background departs from the design rule that `signal` red means "on air"
      only. The app keeps red off its screens (it appears only on the icon); decide whether the
      store and social graphics may use it.
- [ ] Look at the icon on a real iPhone (default, dark, tinted) and Android home screen (adaptive
      and themed), and at the Android status-bar icon while sharing.
- [ ] Store graphics are ready in `docs/brand/store/`; screenshots still need the finished app.
- [ ] Decide whether the store/legal documents (`docs/STORE_LISTING.md`, privacy policy, data
      safety, review notes) switch to "Vice Versa" now or once the name is cleared.

## Today's tape (2026-12-12)

From `docs/progress/tape.md`. Screens built without a design or with a reading of the design:

- [ ] Blank tape (no catch yet today): plain, not designed. Cassette titled "Blank tape", no list,
      no share or erase buttons.
- [ ] Erase confirmation wording (system alert) is not designed.
- [ ] The label's "N MIN" is read as the time from the first to the last catch on the current side
      (tracks carry no duration). "N songs from N strangers" counts each catch as one stranger:
      catches are unlinkable, so two catches can be the same person. Accept or reword.
- [ ] "Share the tape cover" replaces the designed "Save the tape cover" (share sheet, no
      photo-library permission). Check the shared image on both platforms.

## Test backend on Render + Neon

Google Cloud was dropped: its billing account was closed and "not in good standing". The test
backend runs instead on Render (free Docker web service, Frankfurt) with PostgreSQL on Neon (free,
Frankfurt). It runs with `NODE_ENV=development` and `CATALOG_MODE=passthrough`, so it is a test
server, not production. The free Render service sleeps after 15 minutes without traffic (first
request then takes about a minute) and the purge job pauses while it sleeps.

- [x] **Neon**: project `Earshot` (`wispy-math-29602120`, AWS Europe (Frankfurt), PostgreSQL 18),
      linked with `neon init` on 2026-12-11. Local credentials are in `.env.local` (ignored by git).
      For Render, use the **direct** connection string: `DATABASE_URL_UNPOOLED` in `.env.local`, or
      **Connect** in the Neon console with "Connection pooling" off.
- [x] **Render**: done on 2026-12-11. Blueprint `earshot`, service `earshot-backend`, branch
      `deploy-render`, live at https://earshot-backend-1eoh.onrender.com (health, registration,
      tokens, now-playing, 401 without auth and device deletion checked). Original step: sign up at https://render.com with the GitHub account that owns the repository,
      then **New → Blueprint**, pick this repository and branch, and paste the Neon string when
      asked for `DATABASE_URL`. Render generates `ENCOUNTER_REF_KEY` and `DEDUPE_KEY`.
      Expected: the deploy log shows "Migrations applied." and the service turns "Live";
      `curl https://<service>.onrender.com/v1/health` returns `{"status":"ok"}`.

## iPhone test install with EAS Build (no Mac needed)

EAS is set up (2026-12-11): Expo account `holaaomoran`, project `@holaaomoran/earshot`
(`75ea936e-4897-4101-8bc4-426a4263b112`). The `preview` profile builds in Expo's cloud and points
at the Render test backend.

- [ ] Join the Apple Developer Program (above). EAS cannot sign an iPhone build without it.
- [ ] Choose the final bundle identifier before the first iOS build: EAS registers it with Apple,
      and `com.earshot.app` may already belong to someone else.
- [ ] Register the iPhone: the agent runs `eas device:create`; open the link it prints on the
      iPhone and install the profile it offers.
- [ ] Build: the agent runs `eas build --platform ios --profile preview`. When it asks for the
      Apple ID and password, type them yourself in the terminal.
- [ ] Install: open the build link on the iPhone, install, then enable
      **Settings → Privacy & Security → Developer Mode** and restart.
      Expected: the app opens on "Nearby", and Diagnostics shows both `pong:…:ios` lines.
