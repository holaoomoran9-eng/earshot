// Proves the manifest and Info.plist checks fail on a location permission (SPEC §9).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const dir = mkdtempSync(join(tmpdir(), 'earshot-checks-'));
const scripts = new URL('..', import.meta.url).pathname;

function check(script, content) {
  const file = join(dir, `${Math.random()}.xml`);
  writeFileSync(file, content);
  return spawnSync('node', [join(scripts, script), file], { encoding: 'utf8' }).status;
}

const perm = (name, extra = '') =>
  `<uses-permission android:name="android.permission.${name}" ${extra}/>`;
const goodManifest = (extra = '') => `<manifest>
  ${perm('BLUETOOTH_SCAN', 'android:usesPermissionFlags="neverForLocation"')}
  ${['BLUETOOTH_ADVERTISE', 'BLUETOOTH_CONNECT', 'POST_NOTIFICATIONS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_CONNECTED_DEVICE', 'INTERNET'].map((p) => perm(p)).join('\n')}
  <uses-feature android:name="android.hardware.bluetooth_le" android:required="true"/>
  ${extra}
</manifest>`;

test('manifest check passes a compliant manifest', () => {
  assert.equal(check('check-manifest.mjs', goodManifest()), 0);
});
test('manifest check fails on a location permission', () => {
  assert.equal(check('check-manifest.mjs', goodManifest(perm('ACCESS_FINE_LOCATION'))), 1);
  assert.equal(check('check-manifest.mjs', goodManifest(perm('ACCESS_COARSE_LOCATION'))), 1);
});
test('manifest check fails without neverForLocation', () => {
  assert.equal(
    check(
      'check-manifest.mjs',
      goodManifest().replace(' android:usesPermissionFlags="neverForLocation"', ''),
    ),
    1,
  );
});

const plist = (extra = '') => `<plist><dict>
  <key>NSBluetoothAlwaysUsageDescription</key><string>x</string>
  <key>NSAppleMusicUsageDescription</key><string>x</string>
  <key>UIBackgroundModes</key><array><string>bluetooth-central</string><string>bluetooth-peripheral</string></array>
  ${extra}
</dict></plist>`;

test('plist check passes a compliant Info.plist', () => {
  assert.equal(check('check-plist.mjs', plist()), 0);
});
test('plist check fails on a location usage key', () => {
  assert.equal(
    check(
      'check-plist.mjs',
      plist('<key>NSLocationWhenInUseUsageDescription</key><string>x</string>'),
    ),
    1,
  );
});
