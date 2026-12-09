// Fails if the generated Info.plist has a location usage key or misses a required entry
// (SPEC §9). Usage: node scripts/check-plist.mjs <Info.plist>
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: check-plist.mjs <Info.plist>');
  process.exit(2);
}
const xml = readFileSync(file, 'utf8');
const keys = [...xml.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1]);
const problems = [];

for (const k of keys) if (/Location/i.test(k)) problems.push(`location key present: ${k}`);
for (const k of [
  'NSBluetoothAlwaysUsageDescription',
  'NSAppleMusicUsageDescription',
  'UIBackgroundModes',
])
  if (!keys.includes(k)) problems.push(`${k} missing`);
for (const mode of ['bluetooth-central', 'bluetooth-peripheral'])
  if (!xml.includes(`<string>${mode}</string>`)) problems.push(`background mode ${mode} missing`);

if (problems.length) {
  console.error(`✗ Info.plist check failed for ${file}:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log('✓ Info.plist check passed (no location keys).');
