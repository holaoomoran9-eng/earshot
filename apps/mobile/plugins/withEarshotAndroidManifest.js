// Adds the Android manifest entries from SPEC §9 that the app config cannot express:
// Bluetooth permissions (BLUETOOTH_SCAN with neverForLocation), foreground service,
// notifications, the BLE hardware feature and the <queries> block for "Open in" links.
// Services (foreground service, notification listener) are declared by the native modules'
// own manifests and merged at build time.
const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
  { name: 'android.permission.BLUETOOTH_SCAN', flags: 'neverForLocation' },
  { name: 'android.permission.BLUETOOTH_ADVERTISE' },
  { name: 'android.permission.BLUETOOTH_CONNECT' },
  { name: 'android.permission.POST_NOTIFICATIONS' },
  { name: 'android.permission.FOREGROUND_SERVICE' },
  { name: 'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE' },
  { name: 'android.permission.INTERNET' },
];

// Allowlisted music apps (SPEC §6). Verify each against Google Play before release.
const MUSIC_PACKAGES = [
  'com.spotify.music',
  'com.google.android.apps.youtube.music',
  'com.apple.android.music',
  'deezer.android.app',
  'com.aspiro.tidal',
  'com.amazon.mp3',
  'com.soundcloud.android',
  'com.qobuz.music',
];

function upsertPermissions(manifest) {
  const list = (manifest['uses-permission'] ??= []);
  for (const p of PERMISSIONS) {
    const existing = list.find((e) => e.$['android:name'] === p.name);
    const entry = existing ?? { $: { 'android:name': p.name } };
    if (p.flags) entry.$['android:usesPermissionFlags'] = p.flags;
    if (!existing) list.push(entry);
  }
}

function upsertFeature(manifest) {
  const list = (manifest['uses-feature'] ??= []);
  const name = 'android.hardware.bluetooth_le';
  const existing = list.find((e) => e.$['android:name'] === name);
  if (existing) existing.$['android:required'] = 'true';
  else list.push({ $: { 'android:name': name, 'android:required': 'true' } });
}

function upsertQueries(manifest) {
  const queries = (manifest.queries ??= [{}]);
  const q = queries[0];
  const pkgs = (q.package ??= []);
  for (const name of MUSIC_PACKAGES) {
    if (!pkgs.some((p) => p.$['android:name'] === name)) pkgs.push({ $: { 'android:name': name } });
  }
}

module.exports = function withEarshotAndroidManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] ??= 'http://schemas.android.com/tools';
    upsertPermissions(manifest);
    upsertFeature(manifest);
    upsertQueries(manifest);
    return cfg;
  });
};
module.exports.PERMISSIONS = PERMISSIONS;
module.exports.MUSIC_PACKAGES = MUSIC_PACKAGES;
