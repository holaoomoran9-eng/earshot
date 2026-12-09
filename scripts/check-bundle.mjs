// Fails if a JavaScript bundle contains the Diagnostics screen or its test buttons (SPEC §9: they
// are absent from release builds). Works on plain JS bundles and on Hermes bytecode, whose string
// table keeps ASCII strings as plain bytes. Usage: node scripts/check-bundle.mjs <file|dir>...
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Text and identifiers that only the debug-only code in apps/mobile/src/diagnostics/ uses.
// scripts/test/release.test.mjs checks that each still appears there, so a rename cannot make
// this check pass by accident.
export const MARKERS = [
  'injectSighting',
  'Inject simulated sighting',
  'Publish test track',
  'Earshot test track',
  'Reset device (new tokens)',
  'Run tick now',
  'Now-playing module',
];

function files(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((e) => files(join(path, e.name)));
}

/** Markers found in one buffer, in UTF-8/Latin-1 or UTF-16LE form. */
export function markersIn(buf) {
  return MARKERS.filter(
    (m) => buf.includes(Buffer.from(m, 'utf8')) || buf.includes(Buffer.from(m, 'utf16le')),
  );
}

function main(paths) {
  if (paths.length === 0) {
    console.error('usage: check-bundle.mjs <bundle file or directory>...');
    process.exit(2);
  }
  const scanned = paths.flatMap(files).filter((f) => /\.(js|hbc|bundle|jsbundle)$/.test(f));
  if (scanned.length === 0) {
    console.error(`✗ no bundle (.js, .hbc, .bundle, .jsbundle) found in ${paths.join(', ')}`);
    process.exit(1);
  }
  const problems = scanned.flatMap((f) =>
    markersIn(readFileSync(f)).map((m) => `${f}: contains "${m}"`),
  );
  if (problems.length) {
    console.error(`✗ Diagnostics code found in a release bundle:\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
  console.log(
    `✓ Bundle check passed: ${scanned.length} file(s), none of ${MARKERS.length} Diagnostics markers.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
