import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HealthResponse } from '../src/index.ts';

const schemas: Record<string, { response?: { parse: (v: unknown) => unknown } }> = {
  'health.json': { response: HealthResponse },
};

describe('api-examples', () => {
  const dir = join(import.meta.dirname, '..', 'api-examples');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    it(`${file} matches its schema`, () => {
      const example = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      const schema = schemas[file];
      expect(schema, `no schema registered for ${file}`).toBeDefined();
      schema?.response?.parse(example.response.body);
    });
  }
});
