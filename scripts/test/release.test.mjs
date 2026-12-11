// Release-build checks (SPEC §9 "Quality bar", §12 M6): each check passes a clean input and fails
// on a bad one, and the release settings in apps/mobile do what they claim.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MARKERS } from '../check-bundle.mjs';

const require = createRequire(import.meta.url);
const scripts = new URL('..', import.meta.url).pathname;
const mobile = join(scripts, '..', 'apps', 'mobile');
const dir = mkdtempSync(join(tmpdir(), 'earshot-release-test-'));

let n = 0;
function write(name, content) {
  const file = join(dir, `${n++}-${name}`);
  writeFileSync(file, content);
  return file;
}
const status = (script, ...args) =>
  spawnSync('node', [join(scripts, script), ...args], { encoding: 'utf8' }).status;

// --- Bundle scan -----------------------------------------------------------------------------

test('bundle check passes a bundle without Diagnostics code', () => {
  assert.equal(status('check-bundle.mjs', write('a.js', 'var a="Earshot";settings();')), 0);
});

test('bundle check fails on each Diagnostics marker, as text or UTF-16', () => {
  for (const m of MARKERS) {
    assert.equal(status('check-bundle.mjs', write('b.js', `x.${m}(1)`)), 1, m);
    const utf16 = Buffer.concat([Buffer.from([0xc6, 0x1f]), Buffer.from(m, 'utf16le')]);
    assert.equal(status('check-bundle.mjs', write('c.hbc', utf16)), 1, `${m} (utf16)`);
  }
});

test('bundle check scans directories and fails when there is nothing to scan', () => {
  const d = join(dir, 'bundles');
  mkdirSync(join(d, 'nested'), { recursive: true });
  writeFileSync(join(d, 'nested', 'index.js'), 'radio.injectSighting(t,-60)');
  assert.equal(status('check-bundle.mjs', d), 1);
  assert.equal(status('check-bundle.mjs', write('notes.txt', 'nothing')), 1);
});

test('every marker still appears in the debug-only code', () => {
  const src = join(mobile, 'src', 'diagnostics');
  const text = readdirSync(src)
    .map((f) => readFileSync(join(src, f), 'utf8'))
    .join('\n');
  for (const m of MARKERS) assert.ok(text.includes(m), `${m} not found in src/diagnostics`);
});

// --- Cleartext (Android) ---------------------------------------------------------------------

const manifest = (attrs = '') =>
  `<manifest><application android:name=".MainApplication" ${attrs}/></manifest>`;

test('cleartext check passes a manifest without cleartext', () => {
  assert.equal(status('check-cleartext.mjs', write('m.xml', manifest())), 0);
  assert.equal(
    status('check-cleartext.mjs', write('m.xml', manifest('android:usesCleartextTraffic="false"'))),
    0,
  );
});

test('cleartext check fails on usesCleartextTraffic="true"', () => {
  assert.equal(
    status('check-cleartext.mjs', write('m.xml', manifest('android:usesCleartextTraffic="true"'))),
    1,
  );
});

test('cleartext check follows the network security config', () => {
  const m = write('m.xml', manifest('android:networkSecurityConfig="@xml/nsc"'));
  const res = join(dir, 'res-bad', 'xml');
  mkdirSync(res, { recursive: true });
  writeFileSync(
    join(res, 'nsc.xml'),
    '<network-security-config><base-config cleartextTrafficPermitted="true"/></network-security-config>',
  );
  assert.equal(status('check-cleartext.mjs', m, join(dir, 'res-bad')), 1);
  // Not found: cannot verify, so it fails.
  assert.equal(status('check-cleartext.mjs', m), 1);
  const ok = join(dir, 'res-ok', 'xml');
  mkdirSync(ok, { recursive: true });
  writeFileSync(
    join(ok, 'nsc.xml'),
    '<network-security-config><base-config cleartextTrafficPermitted="false"/></network-security-config>',
  );
  assert.equal(status('check-cleartext.mjs', m, join(dir, 'res-ok')), 0);
});

// --- App Transport Security (iPhone) ---------------------------------------------------------

const plist = (extra = '') => `<plist><dict>
  <key>NSBluetoothAlwaysUsageDescription</key><string>x</string>
  <key>NSAppleMusicUsageDescription</key><string>x</string>
  <key>UIBackgroundModes</key><array><string>bluetooth-central</string><string>bluetooth-peripheral</string></array>
  ${extra}
</dict></plist>`;
const ats = (inner) => `<key>NSAppTransportSecurity</key><dict>${inner}</dict>`;

test('release plist check passes without ATS exceptions', () => {
  assert.equal(status('check-plist.mjs', '--release', write('i.plist', plist())), 0);
  assert.equal(
    status(
      'check-plist.mjs',
      '--release',
      write('i.plist', plist(ats('<key>NSAllowsArbitraryLoads</key><false/>'))),
    ),
    0,
  );
});

test('release plist check fails on local networking or arbitrary loads', () => {
  for (const inner of [
    '<key>NSAllowsLocalNetworking</key><true/>',
    '<key>NSAllowsArbitraryLoads</key>\n  <true/>',
    '<key>NSAllowsArbitraryLoadsInWebContent</key><true/>',
    '<key>NSExceptionDomains</key><dict><key>example.com</key><dict><key>NSExceptionAllowsInsecureHTTPLoads</key><true/></dict></dict>',
  ]) {
    assert.equal(
      status('check-plist.mjs', '--release', write('i.plist', plist(ats(inner)))),
      1,
      inner,
    );
  }
});

test('debug plist check still allows local networking', () => {
  const file = write('i.plist', plist(ats('<key>NSAllowsLocalNetworking</key><true/>')));
  assert.equal(status('check-plist.mjs', file), 0);
});

// --- App config ------------------------------------------------------------------------------

/** Loads app.config.ts in a fresh process with the given environment. */
function appConfig(env) {
  const code = `import(${JSON.stringify(join(mobile, 'app.config.ts'))}).then((m) => {
    const f = m.default.default ?? m.default;
    process.stdout.write(JSON.stringify(f({ config: {} })));
  });`;
  const r = spawnSync('node', ['--no-warnings', '--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env },
  });
  return r.status === 0 ? { config: JSON.parse(r.stdout) } : { error: r.stderr };
}

test('release config refuses a backend URL that is not https', () => {
  for (const url of [undefined, 'http://192.168.1.10:8080', 'https://', 'ftp://x']) {
    const r = appConfig({ EARSHOT_RELEASE: '1', ...(url ? { EARSHOT_API_URL: url } : {}) });
    assert.match(r.error ?? '', /EARSHOT_API_URL to be an https:\/\/ URL/, String(url));
  }
});

test('release config uses https and asks the plugin to drop ATS exceptions', () => {
  const { config } = appConfig({ EARSHOT_RELEASE: '1', EARSHOT_API_URL: 'https://api.example' });
  assert.equal(config.extra.apiUrl, 'https://api.example');
  assert.equal(config.ios.infoPlist.NSAppTransportSecurity, undefined);
  assert.deepEqual(
    config.plugins.find((p) => Array.isArray(p) && p[0] === './plugins/withReleaseBuild'),
    ['./plugins/withReleaseBuild', { release: true }],
  );
});

test('development config keeps HTTP to the LAN backend', () => {
  const { config } = appConfig({ EARSHOT_API_URL: 'http://192.168.1.10:8080' });
  assert.equal(config.extra.apiUrl, 'http://192.168.1.10:8080');
  assert.deepEqual(config.ios.infoPlist.NSAppTransportSecurity, { NSAllowsLocalNetworking: true });
});

// --- Config plugin ---------------------------------------------------------------------------

const plugin = require(join(mobile, 'plugins', 'withReleaseBuild.js'));
const GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}`;

test('release signing reads the upload key from the environment', () => {
  const out = plugin.addReleaseSigning(GRADLE);
  for (const v of plugin.SIGNING_ENV) assert.ok(out.includes(`System.getenv('${v}')`), v);
  // The debug build type keeps the debug key; the release build type chooses.
  assert.match(out, /debug \{\n\s+signingConfig signingConfigs\.debug\n\s+\}/);
  assert.match(out, /release \{\n[^}]*\/\/ earshot: release signing[\s\S]*signingConfigs\.release/);
  assert.equal(plugin.addReleaseSigning(out), out, 'idempotent');
  assert.ok(!/storePassword\s+'/.test(out.replace("storeFile file('debug.keystore')", '')));
});

test('release signing fails loudly on an unknown build.gradle', () => {
  assert.throws(() => plugin.addReleaseSigning('android { }'), /expected signingConfigs/);
});

test('stripAts removes every App Transport Security relaxation', () => {
  const p = {
    NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
    Other: 1,
  };
  assert.deepEqual(plugin.stripAts(p), { Other: 1 });
  assert.deepEqual(plugin.stripAts({ Other: 1 }), { Other: 1 });
});

// --- Metro resolver --------------------------------------------------------------------------

const { withoutDiagnostics, RELEASE_ROUTER_CTX } = require(join(mobile, 'metro', 'release.js'));

function resolverContext(dev, filePath) {
  return {
    dev,
    originModulePath: join(mobile, 'app', 'settings.tsx'),
    resolveRequest: () => ({ type: 'sourceFile', filePath }),
  };
}

test('development bundles resolve everything as usual', () => {
  const target = join(mobile, 'src', 'diagnostics', 'RadioPanel.tsx');
  const resolve = withoutDiagnostics(null);
  assert.equal(resolve(resolverContext(true, target), './x', 'ios').filePath, target);
  assert.notEqual(
    resolve(resolverContext(true, target), 'expo-router/_ctx', 'ios').filePath,
    RELEASE_ROUTER_CTX,
  );
});

test('release bundles use the route context without Diagnostics', () => {
  const resolve = withoutDiagnostics(null);
  const r = resolve(resolverContext(false, '/x'), 'expo-router/_ctx', 'android');
  assert.equal(r.filePath, RELEASE_ROUTER_CTX);
});

test('release bundles refuse any import of debug-only code', () => {
  const resolve = withoutDiagnostics(null);
  for (const target of [
    join(mobile, 'src', 'diagnostics', 'RadioPanel.tsx'),
    join(mobile, 'src', 'diagnostics', 'strings.ts'),
    join(mobile, 'app', 'diagnostics.tsx'),
  ]) {
    assert.throws(() => resolve(resolverContext(false, target), './x', 'ios'), /debug-only/);
  }
  const ok = join(mobile, 'src', 'ui', 'strings.ts');
  assert.equal(resolve(resolverContext(false, ok), './x', 'ios').filePath, ok);
});

test('the release route context leaves out only the Diagnostics route', () => {
  const src = readFileSync(RELEASE_ROUTER_CTX, 'utf8');
  const pattern = new RegExp(/require\.context\([^,]+,\s*true,\s*\/(.+)\/,/.exec(src)[1]);
  for (const route of ['./diagnostics.tsx', './diagnostics.ios.tsx', './+html.tsx', './a+api.ts'])
    assert.ok(!pattern.test(route), route);
  for (const route of [
    './settings.tsx',
    './_layout.tsx',
    './(tabs)/index.tsx',
    './catch/[ref].tsx',
    './onboarding/age.tsx',
  ])
    assert.ok(pattern.test(route), route);
});
