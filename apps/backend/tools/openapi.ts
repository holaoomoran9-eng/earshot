// Writes apps/backend/openapi.json from the protocol registry. Run: pnpm --filter @earshot/backend openapi
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderOpenApi } from '../src/openapi.ts';

writeFileSync(join(import.meta.dirname, '..', 'openapi.json'), renderOpenApi());
console.log('openapi.json written');
