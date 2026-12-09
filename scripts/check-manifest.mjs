// Fails if the merged Android manifest requests a location permission or misses a required
// entry (SPEC §9, §10 rule 4). Usage: node scripts/check-manifest.mjs <merged AndroidManifest.xml>
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: check-manifest.mjs <AndroidManifest.xml>');
  process.exit(2);
}
const xml = readFileSync(file, 'utf8');
const problems = [];

const permissions = [...xml.matchAll(/<uses-permission(?:-sdk-\d+)?\b[^>]*>/g)].map((m) => m[0]);
const names = permissions.map((p) => /android:name="([^"]+)"/.exec(p)?.[1] ?? '');

for (const n of names) {
  if (/LOCATION/i.test(n)) problems.push(`location permission present: ${n}`);
  if (/RECEIVE_BOOT_COMPLETED|RECORD_AUDIO|READ_CONTACTS/.test(n))
    problems.push(`forbidden permission: ${n}`);
}
const scan = permissions.find((p) => p.includes('android.permission.BLUETOOTH_SCAN'));
if (!scan) problems.push('BLUETOOTH_SCAN missing');
else if (!/usesPermissionFlags="neverForLocation"/.test(scan))
  problems.push('BLUETOOTH_SCAN lacks usesPermissionFlags="neverForLocation"');
for (const required of [
  'BLUETOOTH_ADVERTISE',
  'BLUETOOTH_CONNECT',
  'POST_NOTIFICATIONS',
  'FOREGROUND_SERVICE',
  'FOREGROUND_SERVICE_CONNECTED_DEVICE',
  'INTERNET',
]) {
  if (!names.includes(`android.permission.${required}`)) problems.push(`${required} missing`);
}
if (
  !/<uses-feature[^>]*android:name="android.hardware.bluetooth_le"[^>]*android:required="true"/.test(
    xml,
  )
)
  problems.push('uses-feature bluetooth_le (required) missing');

if (problems.length) {
  console.error(`✗ Manifest check failed for ${file}:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(`✓ Manifest check passed (${names.length} permissions, no location).`);
