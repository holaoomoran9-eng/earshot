// Android part of `pnpm run check` (SPEC §11): prebuild, native unit tests, debug build,
// merged-manifest check.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MOBILE, ROOT, androidEnv, run } from './lib.mjs';

const env = androidEnv();
run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], {
  cwd: MOBILE,
  env,
});

const android = join(MOBILE, 'android');
const gradlew = join(android, 'gradlew');
// Native unit tests of both local modules, then the debug build.
run(
  gradlew,
  [
    ':earshot-radio:testDebugUnitTest',
    ':earshot-now-playing:testDebugUnitTest',
    ':app:assembleDebug',
    '--console=plain',
  ],
  { cwd: android, env },
);

const mergedDir = join(android, 'app', 'build', 'intermediates', 'merged_manifests', 'debug');
const candidates = [
  join(mergedDir, 'processDebugManifest', 'AndroidManifest.xml'),
  join(mergedDir, 'AndroidManifest.xml'),
];
let merged = candidates.find(existsSync);
if (!merged && existsSync(mergedDir)) {
  const walk = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
    );
  merged = walk(mergedDir).find((f) => f.endsWith('AndroidManifest.xml'));
}
if (!merged) {
  console.error('✗ merged AndroidManifest.xml not found');
  process.exit(1);
}
run('node', [join(ROOT, 'scripts', 'check-manifest.mjs'), merged]);
