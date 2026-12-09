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

  describe('ATTESTATION_REQUIRED', () => {
    const account = Buffer.from(
      JSON.stringify({ client_email: 'x@example.invalid', private_key: 'k' }),
    ).toString('base64');
    const verifiers = {
      PLAY_INTEGRITY_PACKAGE_NAME: 'app.earshot',
      PLAY_INTEGRITY_SERVICE_ACCOUNT: account,
      APP_ATTEST_APP_ID: 'ABCDE12345.app.earshot',
    };
    it('is off by default', () => {
      expect(loadConfig(env).ATTESTATION_REQUIRED).toBe(false);
    });
    it('accepts only true or false', () => {
      expect(() => loadConfig({ ...env, ATTESTATION_REQUIRED: 'yes' })).toThrow(
        /ATTESTATION_REQUIRED/,
      );
    });
    it('refuses to start with the flag on and no verifier configuration', () => {
      expect(() => loadConfig({ ...env, ATTESTATION_REQUIRED: 'true' })).toThrow(
        /PLAY_INTEGRITY_PACKAGE_NAME[\s\S]*PLAY_INTEGRITY_SERVICE_ACCOUNT[\s\S]*APP_ATTEST_APP_ID/,
      );
    });
    it('refuses a service account that is not a base64 JSON key, and a malformed App ID', () => {
      expect(() =>
        loadConfig({
          ...env,
          ...verifiers,
          ATTESTATION_REQUIRED: 'true',
          PLAY_INTEGRITY_SERVICE_ACCOUNT: 'bm9wZQ==',
        }),
      ).toThrow(/PLAY_INTEGRITY_SERVICE_ACCOUNT/);
      expect(() =>
        loadConfig({ ...env, ...verifiers, ATTESTATION_REQUIRED: 'true', APP_ATTEST_APP_ID: 'x' }),
      ).toThrow(/APP_ATTEST_APP_ID/);
    });
    it('starts with the flag on when both verifiers are configured', () => {
      const c = loadConfig({ ...env, ...verifiers, ATTESTATION_REQUIRED: 'true' });
      expect(c.ATTESTATION_REQUIRED).toBe(true);
      expect(c.APP_ATTEST_ENVIRONMENT).toBe('production');
    });
    it('never echoes the service-account secret in the error', () => {
      const secret = Buffer.from('{"private_key":"TOP-SECRET"}').toString('base64');
      expect(() =>
        loadConfig({
          ...env,
          ...verifiers,
          ATTESTATION_REQUIRED: 'true',
          PLAY_INTEGRITY_SERVICE_ACCOUNT: secret,
        }),
      ).not.toThrow(/TOP-SECRET|eyJwcml2YXRl/);
    });
  });
});
