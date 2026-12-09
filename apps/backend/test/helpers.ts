import type { Config } from '../src/config.ts';

export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    DATABASE_URL:
      process.env.TEST_DATABASE_URL ?? 'postgres://earshot:earshot@localhost:5432/earshot_test',
    PORT: 0,
    NODE_ENV: 'test',
    ENCOUNTER_REF_KEY: Buffer.alloc(32, 1).toString('base64'),
    DEDUPE_KEY: Buffer.alloc(32, 2).toString('base64'),
    CATALOG_MODE: 'passthrough',
    ...overrides,
  };
}
