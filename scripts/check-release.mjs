// `pnpm run check:release` (SPEC §9 "Quality bar", §12 M6): proves that release builds contain
// neither the Diagnostics screen nor cleartext HTTP.
//
//   1. Exports the production JS bundle for Android and iPhone and scans it for Diagnostics markers.
//   2. Android: release prebuild, `assembleRelease`, then the merged release manifest (location and
//      required entries, cleartext), the Hermes bundle inside the APK, and the embedded app config.
//   3. iPhone (macOS only): release prebuild and the generated Info.plist (no ATS exception); then
//      a Release build for the simulator (unsigned) and the same checks on the built .app.
//
// Runs with EARSHOT_RELEASE=1. EARSHOT_API_URL defaults to a placeholder https URL. Signing: the
// APK is signed with the upload key when EARSHOT_UPLOAD_* is set, else with the debug key (the
// output says which). An App Store archive needs Apple signing, so iPhone is built for the
// simulator in the Release configuration instead.
//
// Flags: --no-android-build, --no-ios-build (skip the slow native builds; the bundle and
// generated-config checks still run).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MARKERS } from './check-bundle.mjs';
import { MOBILE, ROOT, androidEnv, run } from './lib.mjs';

const args = new Set(process.argv.slice(2));
const out = mkdtempSync(join(tmpdir(), 'earshot-release-'));
const node = (script, ...rest) => run('node', [join(ROOT, 'scripts', script), ...rest]);
const notes = [];

const env = {
  ...process.env,
  EARSHOT_RELEASE: '1',
  EARSHOT_API_URL: process.env.EARSHOT_API_URL ?? 'https://api.earshot.invalid',
};
if (!process.env.EARSHOT_API_URL)
  notes.push(`EARSHOT_API_URL not set: used the placeholder ${env.EARSHOT_API_URL}.`);

const walk = (d) =>
  existsSync(d)
    ? readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
      )
    : [];

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/** The embedded app config must point at an https backend (SPEC §9). */
function checkAppConfig(json, where) {
  const apiUrl = JSON.parse(json)?.extra?.apiUrl;
  if (typeof apiUrl !== 'string' || !apiUrl.startsWith('https://'))
    fail(`${where}: extra.apiUrl is ${JSON.stringify(apiUrl)}, expected an https:// URL`);
  console.log(`✓ ${where}: apiUrl ${apiUrl}`);
}

// 0. The markers must still exist in the debug-only code, or step 1 would prove nothing.
const debugSource = walk(join(MOBILE, 'src', 'diagnostics'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');
const stale = MARKERS.filter((m) => !debugSource.includes(m));
if (stale.length) fail(`markers missing from src/diagnostics (update check-bundle.mjs): ${stale}`);

// 1. Production JS bundles (plain JS, so the scan reads real source text).
for (const platform of ['android', 'ios']) {
  const dir = join(out, `export-${platform}`);
  run(
    'pnpm',
    ['exec', 'expo', 'export', '--platform', platform, '--no-bytecode', '--output-dir', dir],
    { cwd: MOBILE, env },
  );
  node('check-bundle.mjs', dir);
}

// 2. Android release build.
if (!args.has('--no-android-build')) {
  const aenv = { ...androidEnv(), ...env };
  run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], {
    cwd: MOBILE,
    env: aenv,
  });
  const android = join(MOBILE, 'android');
  // One ABI is enough to prove the build; set ORG_GRADLE_PROJECT_reactNativeArchitectures to
  // build others.
  const abi = aenv.ORG_GRADLE_PROJECT_reactNativeArchitectures ?? 'arm64-v8a';
  run(
    join(android, 'gradlew'),
    [':app:assembleRelease', `-PreactNativeArchitectures=${abi}`, '--console=plain'],
    { cwd: android, env: aenv },
  );

  const build = join(android, 'app', 'build');
  const manifest = walk(join(build, 'intermediates', 'merged_manifests', 'release')).find((f) =>
    f.endsWith('AndroidManifest.xml'),
  );
  if (!manifest) fail('merged release AndroidManifest.xml not found');
  node('check-manifest.mjs', manifest);
  node(
    'check-cleartext.mjs',
    manifest,
    join(android, 'app', 'src', 'main', 'res'),
    join(build, 'intermediates', 'packaged_res', 'release'),
  );

  const apk = walk(join(build, 'outputs', 'apk', 'release')).find((f) => f.endsWith('.apk'));
  if (!apk) fail('release APK not found');
  const unzip = (entry) => {
    const r = spawnSync('unzip', ['-p', apk, entry], { maxBuffer: 1 << 30 });
    if (r.status !== 0 || r.stdout.length === 0) fail(`${entry} not found in ${apk}`);
    return r.stdout;
  };
  const hbc = join(out, 'index.android.bundle');
  writeFileSync(hbc, unzip('assets/index.android.bundle'));
  node('check-bundle.mjs', hbc);
  checkAppConfig(unzip('assets/app.config').toString('utf8'), 'APK assets/app.config');
  notes.push(`Android release APK (${abi}): ${apk}`);
  notes.push(
    process.env.EARSHOT_UPLOAD_STORE_FILE
      ? 'APK signed with the upload key from EARSHOT_UPLOAD_STORE_FILE.'
      : 'APK signed with the DEBUG key (EARSHOT_UPLOAD_* not set): fine for this check, not for Google Play.',
  );
}

// 3. iPhone (macOS only).
if (process.platform !== 'darwin') {
  notes.push('iPhone checks skipped: they need macOS with Xcode.');
} else {
  run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'ios', '--clean'], { cwd: MOBILE, env });
  const ios = join(MOBILE, 'ios');
  const workspace = readdirSync(ios).find((f) => f.endsWith('.xcworkspace'));
  if (!workspace) fail('no .xcworkspace after prebuild');
  const scheme = workspace.replace(/\.xcworkspace$/, '');
  node('check-plist.mjs', '--release', join(ios, scheme, 'Info.plist'));

  if (!args.has('--no-ios-build')) {
    const derived = join(out, 'ios-derived');
    run(
      'xcodebuild',
      [
        '-workspace',
        join(ios, workspace),
        '-scheme',
        scheme,
        '-configuration',
        'Release',
        '-sdk',
        'iphonesimulator',
        '-destination',
        'generic/platform=iOS Simulator',
        '-derivedDataPath',
        derived,
        'CODE_SIGNING_ALLOWED=NO',
        'build',
      ],
      { cwd: MOBILE, env },
    );
    const app = join(derived, 'Build', 'Products', 'Release-iphonesimulator', `${scheme}.app`);
    if (!existsSync(app)) fail(`${app} not found`);
    const plist = join(out, 'Built-Info.plist');
    run('plutil', ['-convert', 'xml1', '-o', plist, join(app, 'Info.plist')]);
    node('check-plist.mjs', '--release', plist);
    node('check-bundle.mjs', join(app, 'main.jsbundle'));
    const appConfig = walk(app).find((f) => f.endsWith('EXConstants.bundle/app.config'));
    if (!appConfig) fail('EXConstants.bundle/app.config not found in the .app');
    checkAppConfig(readFileSync(appConfig, 'utf8'), '.app EXConstants.bundle/app.config');
    notes.push(`iPhone Release build (simulator, unsigned): ${app}`);
  }
}

console.log(`\n✓ Release check passed.\n  - ${notes.join('\n  - ')}`);
console.log(
  '  - android/ and ios/ now hold a release-mode prebuild; `pnpm run check` regenerates them.',
);
