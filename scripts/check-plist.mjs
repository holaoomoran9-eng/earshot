// Fails if the generated Info.plist has a location usage key or misses a required entry
// (SPEC §9). With --release, also fails on any App Transport Security exception that would allow
// plain HTTP: release builds allow HTTPS only (SPEC §9).
// Usage: node scripts/check-plist.mjs [--release] <Info.plist> (XML plist)
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const release = args.includes('--release');
const file = args.find((a) => a !== '--release');
if (!file) {
  console.error('usage: check-plist.mjs [--release] <Info.plist>');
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

if (release) {
  // Any of these keys set to true lets the app load http:// URLs.
  for (const k of [
    'NSAllowsArbitraryLoads',
    'NSAllowsArbitraryLoadsForMedia',
    'NSAllowsArbitraryLoadsInWebContent',
    'NSAllowsLocalNetworking',
    'NSExceptionAllowsInsecureHTTPLoads',
    'NSTemporaryExceptionAllowsInsecureHTTPLoads',
  ])
    if (new RegExp(`<key>${k}</key>\\s*<true\\s*/>`).test(xml)) problems.push(`${k} is true`);
  if (keys.includes('NSAllowsLocalNetworking')) problems.push('NSAllowsLocalNetworking present');
  if (keys.includes('NSExceptionDomains')) problems.push('NSExceptionDomains present');
}

if (problems.length) {
  console.error(`✗ Info.plist check failed for ${file}:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(
  `✓ Info.plist check passed (no location keys${release ? ', no App Transport Security exception' : ''}).`,
);
