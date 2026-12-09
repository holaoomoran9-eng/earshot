import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

const key = Buffer.alloc(32, 7).toString('base64');
const env = {
  DATABASE_URL: 'postgres://x',
  ENCOUNTER_REF_KEY: key,
  DEDUPE_KEY: key,
  CATALOG_MODE: 'passthrough',
};

describe('config', () => {
  it('loads a valid development configuration with defaults', () => {
    const c = loadConfig(env);
    expect(c.PORT).toBe(8080);
    expect(c.NODE_ENV).toBe('development');
  });
  it('refuses passthrough mode in production', () => {
    expect(() => loadConfig({ ...env, NODE_ENV: 'production' })).toThrow(/passthrough/);
  });
  it('requires MB_USER_AGENT in musicbrainz mode', () => {
    expect(() => loadConfig({ ...env, CATALOG_MODE: 'musicbrainz' })).toThrow(/MB_USER_AGENT/);
  });
  it('rejects keys that are not 32 bytes', () => {
    expect(() => loadConfig({ ...env, DEDUPE_KEY: 'c2hvcnQ=' })).toThrow(/DEDUPE_KEY/);
  });
});
