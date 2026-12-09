import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ApiExample, checkExample, endpoints } from '@earshot/protocol';
import { renderOpenApi } from '../src/openapi.ts';
import { useHarness } from './helpers.ts';

const h = useHarness();
const examplesDir = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'packages',
  'protocol',
  'api-examples',
);

describe('contract with packages/protocol', () => {
  for (const e of endpoints) {
    it(`${e.method} ${e.path} is routed`, () => {
      expect(h.app.hasRoute({ method: e.method, url: e.path })).toBe(true);
    });
    it(`${e.id} example matches the schemas the backend uses`, () => {
      const example = JSON.parse(
        readFileSync(join(examplesDir, `${e.id}.json`), 'utf8'),
      ) as ApiExample;
      checkExample(e, example);
    });
  }

  it('openapi.json is up to date (run `pnpm --filter @earshot/backend openapi`)', () => {
    const committed = readFileSync(join(import.meta.dirname, '..', 'openapi.json'), 'utf8');
    expect(committed).toBe(renderOpenApi());
  });
});
