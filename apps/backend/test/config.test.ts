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
    expect(() => loadConfig({ ...env, CATALOG_MODE: 'musicbrainz', MB_USER_AGENT: '' })).toThrow(
      /MB_USER_AGENT/,
    );
  });
  it('accepts musicbrainz mode in production with a User-Agent of the required form', () => {
    const c = loadConfig({
      ...env,
      NODE_ENV: 'production',
      CATALOG_MODE: 'musicbrainz',
      MB_USER_AGENT: 'Earshot/1.0.0 ( https://example.org/contact )',
    });
    expect(c.CATALOG_MODE).toBe('musicbrainz');
  });
  it('rejects a User-Agent not in the form Earshot/<version> ( <contact> )', () => {
    expect(() =>
      loadConfig({ ...env, CATALOG_MODE: 'musicbrainz', MB_USER_AGENT: 'curl/8.0' }),
    ).toThrow(/Earshot\/<version>/);
  });
  it('ignores an empty MB_USER_AGENT in passthrough mode (as in .env.example)', () => {
    expect(loadConfig({ ...env, MB_USER_AGENT: '' }).CATALOG_MODE).toBe('passthrough');
  });
  it('rejects keys that are not 32 bytes', () => {
    expect(() => loadConfig({ ...env, DEDUPE_KEY: 'c2hvcnQ=' })).toThrow(/DEDUPE_KEY/);
  });
});
