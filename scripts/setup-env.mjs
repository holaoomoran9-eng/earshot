// Creates apps/backend/.env from .env.example on first bootstrap, with fresh random keys.
// Never overwrites an existing file. The .env file is git-ignored.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const target = join(ROOT, 'apps', 'backend', '.env');
if (existsSync(target)) {
  console.log('apps/backend/.env already exists; leaving it unchanged.');
} else {
  const key = () => randomBytes(32).toString('base64');
  const content = readFileSync(join(ROOT, '.env.example'), 'utf8')
    .replace(/^ENCOUNTER_REF_KEY=$/m, `ENCOUNTER_REF_KEY=${key()}`)
    .replace(/^DEDUPE_KEY=$/m, `DEDUPE_KEY=${key()}`);
  writeFileSync(target, content, { mode: 0o600 });
  console.log('Created apps/backend/.env with fresh random keys.');
}
