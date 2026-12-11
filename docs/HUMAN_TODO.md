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
