// `pnpm run check:ios` (SPEC §11), on a Mac with Xcode: Swift unit tests of both modules'
// pure-Swift cores, prebuild, iPhone simulator debug build, Info.plist check.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MOBILE, ROOT, run } from './lib.mjs';

if (process.platform !== 'darwin') {
  console.error('✗ check:ios needs macOS with Xcode.');
  process.exit(1);
}
for (const mod of ['earshot-radio', 'earshot-now-playing']) {
  run('swift', ['test'], { cwd: join(MOBILE, 'modules', mod, 'ios', 'Core') });
}
run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'ios', '--clean'], { cwd: MOBILE });

const ios = join(MOBILE, 'ios');
const workspace = readdirSync(ios).find((f) => f.endsWith('.xcworkspace'));
if (!workspace) {
  console.error('✗ no .xcworkspace after prebuild');
  process.exit(1);
}
const scheme = workspace.replace(/\.xcworkspace$/, '');
run('xcodebuild', [
  '-workspace',
  join(ios, workspace),
  '-scheme',
  scheme,
  '-configuration',
  'Debug',
  '-sdk',
  'iphonesimulator',
  '-destination',
  'generic/platform=iOS Simulator',
  'CODE_SIGNING_ALLOWED=NO',
  'build',
]);
run('node', [join(ROOT, 'scripts', 'check-plist.mjs'), join(ios, scheme, 'Info.plist')]);
