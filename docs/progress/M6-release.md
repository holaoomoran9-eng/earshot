# M6. Launch hardening: release builds

Branch: `m6-release` (from `m5-catalogue-app`). Started 2026-12-09. This file covers the release
build part of M6; attestation, load test and store documents are recorded separately.

M6 check covered here: "Release builds succeed for both platforms with signing set up, and contain
neither the Diagnostics screen nor cleartext HTTP" (SPEC §12), with SPEC §9 "Quality bar" and §11
"App conventions".

## Plan

1. Diagnostics absent from release bundles, not merely redirected: move all debug-only code into
   `src/diagnostics/`; a Metro resolver that, in non-dev bundles, gives Expo Router a route
   context without `app/diagnostics.tsx` and refuses any import of debug-only files.
2. No cleartext HTTP in release: Android main manifest says `usesCleartextTraffic="false"`; iPhone
   release prebuild drops every App Transport Security exception; the app config refuses a release
   build whose `EARSHOT_API_URL` is not https.
3. Release configuration for both stores without secrets: `eas.json` profiles, Android upload key
   from environment variables (EAS-managed credentials on EAS Build), iPhone signing managed by EAS.
4. `pnpm run check:release`: production bundle scan for both platforms, Android release APK with
   manifest, cleartext and bundle checks, iPhone release Info.plist and an unsigned Release
   simulator build with the same checks. Tests for every new check in `scripts/test/`.

## Results (2026-12-09)

### Built

- **Debug-only code in one folder.** `src/diagnostics/`: `DiagnosticsView.tsx`, `RadioPanel.tsx`
  (the test buttons: test track, inject sighting, reset), `safePing.ts` (was `src/diagnostics.ts`)
  and `strings.ts` (the Diagnostics text, moved out of `src/ui/strings.ts`, see deviations).
  `app/diagnostics.tsx` is the only importer.
- **`apps/mobile/metro.config.js` + `metro/release.js`.** Expo's default config with a
  `resolveRequest` wrapper. In non-dev bundles (`expo export`, `expo export:embed` run by Gradle
  and Xcode release builds, EAS Build):
  - `expo-router/_ctx` resolves to `metro/router-ctx.js`: Expo Router 58's own native
    `require.context` pattern with `diagnostics.*` excluded, sync imports. The route is neither
    registered nor bundled.
  - Any import that resolves to `app/diagnostics.tsx` or `src/diagnostics/` fails the bundle with
    an error naming the importer.
  - Development bundles are untouched (the Diagnostics screen still works in debug builds).
  - `app/_layout.tsx` declares the `diagnostics` screen only under `__DEV__`; Settings already
    linked to it only under `__DEV__`.
- **`app.config.ts` release mode.** `EARSHOT_RELEASE=1` (set by the `preview` and `production`
  EAS profiles and by `check:release`) makes the config throw unless `EARSHOT_API_URL` is an
  `https://` URL with a host, and passes `{ release: true }` to the new plugin.
- **`plugins/withReleaseBuild.js`.**
  - Android, always: `android:usesCleartextTraffic="false"` on the main `<application>` (the
    generated debug manifests keep `true` with `tools:replace`, so development builds still reach
    the LAN backend over HTTP).
  - Android, always: a `release` signing config in the generated `app/build.gradle`, read at
    Gradle time from `EARSHOT_UPLOAD_STORE_FILE`, `EARSHOT_UPLOAD_STORE_PASSWORD`,
    `EARSHOT_UPLOAD_KEY_ALIAS`, `EARSHOT_UPLOAD_KEY_PASSWORD`. Without them the release build falls
    back to the debug key and Gradle warns that the result cannot go to Google Play. The plugin
    fails loudly if a future Expo template changes the anchors it edits.
  - iPhone, release mode: removes `NSAllowsLocalNetworking`, every `NSAllowsArbitraryLoads*` key
    and `NSExceptionDomains`. Expo's iOS template adds `NSAllowsLocalNetworking` even when the
    backend is https, so this is needed.
- **`eas.json`.** `development` (dev client, internal), `preview` (internal APK / ad hoc,
  release mode), `production` (AAB, `autoIncrement` with remote app versions, release mode);
  each uses the matching EAS environment for `EARSHOT_API_URL`. `submit.production.android`
  targets the internal testing track as a draft. No credentials in the repository: EAS manages
  the Android upload key and the iPhone certificate and profile.
- **Checks.**
  - `scripts/check-bundle.mjs <file|dir>...`: fails on seven Diagnostics markers (`injectSighting`,
    "Inject simulated sighting", "Publish test track", "Earshot test track", "Reset device (new
    tokens)", "Run tick now", "Now-playing module") in plain JS or Hermes bytecode (UTF-8 and
    UTF-16LE).
  - `scripts/check-cleartext.mjs <manifest> [res dir]...`: fails on
    `usesCleartextTraffic="true"`, on a network security config with
    `cleartextTrafficPermitted="true"`, and on a network security config it cannot find.
  - `scripts/check-plist.mjs --release`: also fails on any ATS exception that allows HTTP.
  - `scripts/check-release.mjs` = `pnpm run check:release` (steps below).
  - `scripts/test/release.test.mjs` (20 tests, part of `check:core`): each check passes a clean
    input and fails a bad one (cleartext flag, permissive network security config, each marker in
    text and UTF-16, ATS exceptions); every marker still exists in `src/diagnostics/`; the app
    config refuses http/empty URLs in release mode and keeps LAN HTTP in development; the Gradle
    edit and ATS removal; the Metro resolver in dev and release; the release route pattern
    excludes only Diagnostics.
- **CI.** The `core` job runs `pnpm run check:release --no-android-build` on Linux: both
  production JS bundles are exported and scanned on every push (about a minute). The native
  release builds stay local (a release APK for four ABIs and an Xcode Release build would double
  the Android and iPhone jobs).

### `pnpm run check:release`

Runs with `EARSHOT_RELEASE=1`; `EARSHOT_API_URL` defaults to the placeholder
`https://api.earshot.invalid`.

1. Every marker is still present in `src/diagnostics/` (otherwise the scan would prove nothing).
2. `expo export --platform android|ios --no-bytecode` and `check-bundle.mjs` on each output.
3. Android (skip with `--no-android-build`): release prebuild, `./gradlew :app:assembleRelease`
   (one ABI, `arm64-v8a`, unless `ORG_GRADLE_PROJECT_reactNativeArchitectures` is set), then
   `check-manifest.mjs` and `check-cleartext.mjs` on the merged release manifest,
   `check-bundle.mjs` on the Hermes bundle inside the APK, and `extra.apiUrl` in the APK's
   embedded app config must be https.
4. iPhone (macOS only): release prebuild and `check-plist.mjs --release` on the generated
   Info.plist; then (skip with `--no-ios-build`) `xcodebuild -configuration Release -sdk
iphonesimulator CODE_SIGNING_ALLOWED=NO`, and the same plist, bundle and apiUrl checks on the
   built `.app`.

Afterwards `android/` and `ios/` hold a release-mode prebuild; `pnpm run check` and
`pnpm run check:ios` regenerate them with `--clean`.

### Releasing (for the README)

| Variable                        | Where                              | Meaning                                                   |
| ------------------------------- | ---------------------------------- | --------------------------------------------------------- |
| `EARSHOT_RELEASE=1`             | eas.json `preview`, `production`   | Release mode: HTTPS only, no ATS exceptions               |
| `EARSHOT_API_URL`               | EAS environment (`eas env:create`) | Backend base URL; must be `https://` in release mode      |
| `EARSHOT_UPLOAD_STORE_FILE`     | local shell only, never committed  | Path to the Android upload keystore (local Gradle builds) |
| `EARSHOT_UPLOAD_STORE_PASSWORD` | local shell only                   | Its store password                                        |
| `EARSHOT_UPLOAD_KEY_ALIAS`      | local shell only                   | Key alias                                                 |
| `EARSHOT_UPLOAD_KEY_PASSWORD`   | local shell only                   | Key password                                              |

- EAS: `eas build --profile production --platform all`, then `eas submit --profile production`.
  EAS Build signs with the credentials it manages (created on the first build).
- Local Android: `EARSHOT_RELEASE=1 EARSHOT_API_URL=https://… npx expo prebuild --platform android
--clean`, then `./gradlew bundleRelease` with the four `EARSHOT_UPLOAD_*` variables set.
- Local iPhone: the same prebuild for `ios`, then archive in Xcode with the team's signing.

### Deviations and interpretations

- **Diagnostics text is not in `src/ui/strings.ts`.** SPEC §9 asks for all text in one strings
  file. The Diagnostics text is debug-only and must not reach release bundles, and the bundle
  check uses some of it as markers, so it lives in `src/diagnostics/strings.ts`. All user-facing
  text is still in `src/ui/strings.ts` (including the Settings row label "Diagnostics", shown in
  debug builds only).
- **Release mode is an explicit flag** (`EARSHOT_RELEASE=1`), not inferred from the build variant:
  the app config cannot see whether Gradle or Xcode will build Debug or Release, and on iPhone the
  generated Info.plist is shared by both configurations. Android release variants never allow
  cleartext regardless of the flag; the flag adds the HTTPS-only URL rule and the iPhone ATS
  removal. A local iPhone Release build made without the flag would keep
  `NSAllowsLocalNetworking`; store builds go through EAS profiles or the documented commands.
- **iPhone release build is unsigned, for the simulator.** An App Store archive needs Apple
  signing (Human). The Release configuration, its JS bundle and its processed Info.plist are what
  `check:release` verifies.
- **Android release APK is signed with the debug key** when no upload key is set; the check says
  so. Signing with the real key is Human (below).
- The native `injectSighting` function stays in the radio module (native, out of scope); no JS in
  release bundles calls it (`injectSighting` is a bundle marker).

### Checks

All run locally on 2026-12-09 (macOS, Xcode, JDK 21).

| Check                                                                                      | Result  | How verified                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release JS bundles (Android, iPhone) contain no Diagnostics screen or test buttons         | Pass    | `pnpm run check:release`: `expo export --no-bytecode` for both platforms, `check-bundle.mjs` finds none of the 7 markers; by hand, the route keys in the Android bundle list every app/ route except `./diagnostics.tsx`. Control: a `--dev` export of the same code contains them. An import of `src/diagnostics/RadioPanel` added to `app/settings.tsx` made the release export fail with "debug-only … imported by app/settings.tsx" (change reverted) |
| Android release build succeeds                                                             | Pass    | `check:release`: release prebuild + `./gradlew :app:assembleRelease` (arm64-v8a), BUILD SUCCESSFUL in 3m 55s; signed with the debug key (no upload key set), Gradle printed the warning                                                                                                                                                                                                                                                                   |
| Android release: no cleartext HTTP, no location, required entries                          | Pass    | Merged release manifest: `check-manifest.mjs` (10 permissions, no location) and `check-cleartext.mjs` (`usesCleartextTraffic="false"`, no network security config); Hermes bundle in the APK clean; APK `assets/app.config` apiUrl is https                                                                                                                                                                                                               |
| iPhone release build succeeds; no ATS exception                                            | Pass    | `check:release`: release prebuild, `check-plist.mjs --release` on the generated Info.plist; `xcodebuild -configuration Release -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO` BUILD SUCCEEDED; built `.app` Info.plist (via `plutil -convert xml1`) passes `--release`, `main.jsbundle` clean, `EXConstants.bundle/app.config` apiUrl https                                                                                                                |
| Release config refuses a non-https backend URL                                             | Pass    | `scripts/test/release.test.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| New checks fail on bad input                                                               | Pass    | `scripts/test/release.test.mjs` (20 tests, in `pnpm run check:core`)                                                                                                                                                                                                                                                                                                                                                                                      |
| `pnpm run check`, `pnpm run check:ios`                                                     | Pass    | Run after the changes                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Human: signing set up (Android upload key or EAS credentials, Apple team and certificates) | Pending | HUMAN_TODO                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Human: signed store builds uploaded to TestFlight and Play internal testing                | Pending | HUMAN_TODO                                                                                                                                                                                                                                                                                                                                                                                                                                                |
