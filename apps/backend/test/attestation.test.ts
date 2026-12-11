import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { type Attestation, attestationRequestData } from '@earshot/protocol';
import { buildApp } from '../src/app.ts';
import {
  type AttestationVerdict,
  type AttestationVerifier,
  PlatformAttestationVerifier,
  type Platform,
} from '../src/services/attestation.ts';
import { call, testConfig, useHarness } from './helpers.ts';

/** Accepts exactly the token "good"; records every call. Never touches the network. */
class FakeVerifier implements AttestationVerifier {
  calls: { platform: Platform; attestation: Attestation; requestData: string }[] = [];
  failWith: Error | null = null;
  verify(platform: Platform, attestation: Attestation, requestData: string) {
    this.calls.push({ platform, attestation, requestData });
    if (this.failWith) return Promise.reject(this.failWith);
    return Promise.resolve<AttestationVerdict>(attestation.token === 'good' ? 'ok' : 'invalid');
  }
}

const android = { platform: 'android', appVersion: '1.0.0', ageConfirmed: true };
const ios = { platform: 'ios', appVersion: '1.0.0', ageConfirmed: true };
const good = { kind: 'play_integrity', token: 'good' };

async function deviceCount(h: ReturnType<typeof useHarness>): Promise<number> {
  const r = await h.db.execute<{ n: string }>(sql`SELECT count(*) AS n FROM devices`);
  return Number(r.rows[0]?.n);
}

describe('registration with ATTESTATION_REQUIRED off (default)', () => {
  const fake = new FakeVerifier();
  const h = useHarness({ attestation: fake });

  it('registers without an attestation', async () => {
    const res = await call(h, 'POST', '/v1/devices', { body: android });
    expect(res.statusCode).toBe(201);
  });
  it('ignores an attestation the app sends and never calls a verifier', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...android, attestation: { kind: 'play_integrity', token: 'bad' } },
    });
    expect(res.statusCode).toBe(201);
    expect(fake.calls).toHaveLength(0);
  });
  it('still rejects a malformed attestation field as invalid_request', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...android, attestation: { kind: 'safetynet', token: 'x' } },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'invalid_request' } });
  });
});

describe('registration with ATTESTATION_REQUIRED on', () => {
  const androidFake = new FakeVerifier();
  const iosFake = new FakeVerifier();
  const h = useHarness({
    config: { ATTESTATION_REQUIRED: true },
    attestation: new PlatformAttestationVerifier(androidFake, iosFake),
  });
  const rejected = {
    error: { code: 'unauthorized', message: 'Device attestation missing or invalid' },
  };

  it('rejects a registration without an attestation (401) and stores nothing', async () => {
    const res = await call(h, 'POST', '/v1/devices', { body: android });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual(rejected);
    expect(await deviceCount(h)).toBe(0);
  });
  it('rejects an invalid attestation with the same answer', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...android, attestation: { kind: 'play_integrity', token: 'forged' } },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual(rejected);
    expect(await deviceCount(h)).toBe(0);
  });
  it('accepts a valid attestation and binds it to platform and app version', async () => {
    androidFake.calls = [];
    const res = await call(h, 'POST', '/v1/devices', { body: { ...android, attestation: good } });
    expect(res.statusCode).toBe(201);
    expect(res.json<{ secret: string }>().secret).toBeTruthy();
    expect(androidFake.calls).toEqual([
      {
        platform: 'android',
        attestation: good,
        requestData: attestationRequestData('android', '1.0.0'),
      },
    ]);
    expect(await deviceCount(h)).toBe(1);
  });
  it('accepts App Attest on iPhone', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...ios, attestation: { kind: 'app_attest', token: 'good', keyId: 'a2V5' } },
    });
    expect(res.statusCode).toBe(201);
  });
  it('rejects an attestation kind from the other platform', async () => {
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...ios, attestation: { kind: 'play_integrity', token: 'good' } },
    });
    expect(res.statusCode).toBe(401);
  });
  it('accepts each attestation once', async () => {
    const body = { ...android, attestation: good };
    expect((await call(h, 'POST', '/v1/devices', { body })).statusCode).toBe(201);
    const again = await call(h, 'POST', '/v1/devices', { body });
    expect(again.statusCode).toBe(401);
    expect(await deviceCount(h)).toBe(1);
  });
  it('accepts each App Attest key once, whatever the attestation object', async () => {
    const att = (token: string) => ({ kind: 'app_attest', token, keyId: 'c2FtZS1rZXk' });
    iosFake.verify = (_p, a) => Promise.resolve(a.token.startsWith('good') ? 'ok' : 'invalid');
    const first = await call(h, 'POST', '/v1/devices', {
      body: { ...ios, attestation: att('good-1') },
    });
    const second = await call(h, 'POST', '/v1/devices', {
      body: { ...ios, attestation: att('good-2') },
    });
    expect([first.statusCode, second.statusCode]).toEqual([201, 401]);
  });
  it('fails closed with server_error when the verifier cannot be reached', async () => {
    androidFake.failWith = new Error('provider down');
    try {
      const res = await call(h, 'POST', '/v1/devices', { body: { ...android, attestation: good } });
      expect(res.statusCode).toBe(500);
      expect(res.json()).toMatchObject({ error: { code: 'server_error' } });
      expect(await deviceCount(h)).toBe(0);
    } finally {
      androidFake.failWith = null;
    }
  });
  it('counts registrations against the IP limit before calling the verifier', async () => {
    for (let i = 0; i < 10; i++) {
      await call(h, 'POST', '/v1/devices', { body: android, ip: '192.0.2.9' });
    }
    androidFake.calls = [];
    const res = await call(h, 'POST', '/v1/devices', {
      body: { ...android, attestation: good },
      ip: '192.0.2.9',
    });
    expect(res.statusCode).toBe(429);
    expect(androidFake.calls).toHaveLength(0);
  });
});

describe('start-up with ATTESTATION_REQUIRED on', () => {
  const h = useHarness();

  it('refuses to build the app when the verifiers are not configured', async () => {
    await expect(
      buildApp({ config: testConfig({ ATTESTATION_REQUIRED: true }), db: h.db }),
    ).rejects.toThrow(/not configured/);
  });
  it('builds the real verifiers from configuration without calling them', async () => {
    const account = Buffer.from(
      JSON.stringify({ client_email: 'x@example.invalid', private_key: 'unused' }),
    ).toString('base64');
    const app = await buildApp({
      config: testConfig({
        ATTESTATION_REQUIRED: true,
        PLAY_INTEGRITY_PACKAGE_NAME: 'app.earshot',
        PLAY_INTEGRITY_SERVICE_ACCOUNT: account,
        APP_ATTEST_APP_ID: 'ABCDE12345.app.earshot',
      }),
      db: h.db,
    });
    expect(app.ctx.attestation).toBeInstanceOf(PlatformAttestationVerifier);
    await app.close();
  });
});
