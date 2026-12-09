// Fails if a merged Android release manifest allows cleartext HTTP (SPEC §9: release builds allow
// HTTPS only): `android:usesCleartextTraffic="true"` anywhere, or a network security config that
// sets `cleartextTrafficPermitted="true"`. A network security config named by the manifest must be
// found in one of the given resource folders, or the check fails because it cannot verify it.
// Usage: node scripts/check-cleartext.mjs <AndroidManifest.xml> [res dir]...
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

const [file, ...resDirs] = process.argv.slice(2);
if (!file) {
  console.error('usage: check-cleartext.mjs <AndroidManifest.xml> [res dir]...');
  process.exit(2);
}
const xml = readFileSync(file, 'utf8');
const problems = [];

if (/android:usesCleartextTraffic\s*=\s*"true"/.test(xml))
  problems.push('android:usesCleartextTraffic="true"');

const walk = (d) =>
  existsSync(d) && statSync(d).isDirectory()
    ? readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
      )
    : [];

for (const m of xml.matchAll(/android:networkSecurityConfig\s*=\s*"@xml\/([^"]+)"/g)) {
  const name = `${m[1]}.xml`;
  const found = resDirs.flatMap(walk).filter((f) => basename(f) === name);
  if (found.length === 0) {
    problems.push(`network security config @xml/${m[1]} not found in the given res folders`);
    continue;
  }
  for (const f of found)
    if (/cleartextTrafficPermitted\s*=\s*"true"/.test(readFileSync(f, 'utf8')))
      problems.push(`${f} permits cleartext traffic`);
}

if (problems.length) {
  console.error(`✗ Cleartext check failed for ${file}:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log('✓ Cleartext check passed (no cleartext HTTP allowed).');
