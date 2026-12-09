// The real verifiers, checked offline: Play Integrity with a fake fetch, App Attest with a test CA.
// SPEC §13: no live call to Google or Apple from tests or CI.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attestationRequestData } from '@earshot/protocol';
import { FakeClock } from '../src/clock.ts';
import { AppAttestVerifier, decodeCbor } from '../src/services/appAttest.ts';
import { PlayIntegrityVerifier } from '../src/services/playIntegrity.ts';

const T = Date.UTC(2027, 5, 1, 12, 0, 0);

describe('PlayIntegrityVerifier', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = {
    client_email: 'verifier@example.invalid',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
  const data = attestationRequestData('android', '1.0.0');
  const verdict = (over: Record<string, unknown> = {}) => ({
    tokenPayloadExternal: {
      requestDetails: {
        requestPackageName: 'app.earshot',
        requestHash: createHash('sha256').update(data).digest('hex'),
        timestampMillis: String(T - 30_000),
      },
      appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED', packageName: 'app.earshot' },
      deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] },
      ...over,
    },
  });

  function setup(decode: () => Response) {
    const urls: string[] = [];
    const fetch = (async (url: string | URL) => {
      urls.push(String(url));
      if (String(url) === 'https://oauth2.googleapis.com/token') {
        return Response.json({ access_token: 'at', expires_in: 3600 });
      }
      return decode();
    }) as typeof globalThis.fetch;
    const v = new PlayIntegrityVerifier({
      packageName: 'app.earshot',
      account,
      clock: new FakeClock(T),
      fetch,
    });
    return { v, urls };
  }
  const att = { kind: 'play_integrity' as const, token: 'tok' };

  it('accepts a recognised app on a device with integrity, and reuses the access token', async () => {
    const { v, urls } = setup(() => Response.json(verdict()));
    expect(await v.verify('android', att, data)).toBe('ok');
    expect(await v.verify('android', att, data)).toBe('ok');
    expect(urls).toEqual([
      'https://oauth2.googleapis.com/token',
      'https://playintegrity.googleapis.com/v1/app.earshot:decodeIntegrityToken',
      'https://playintegrity.googleapis.com/v1/app.earshot:decodeIntegrityToken',
    ]);
  });
  it('answers invalid when Google rejects the token (400)', async () => {
    const { v } = setup(() => new Response('{}', { status: 400 }));
    expect(await v.verify('android', att, data)).toBe('invalid');
  });
  it('throws when Google is unavailable, so registration fails closed', async () => {
    const { v } = setup(() => new Response('', { status: 503 }));
    await expect(v.verify('android', att, data)).rejects.toThrow(/503/);
  });
  it.each([
    [
      'another package',
      { appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED', packageName: 'evil' } },
    ],
    [
      'a side-loaded app',
      {
        appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION', packageName: 'app.earshot' },
      },
    ],
    ['a device without integrity', { deviceIntegrity: { deviceRecognitionVerdict: [] } }],
    [
      'a token bound to other data',
      {
        requestDetails: {
          requestPackageName: 'app.earshot',
          requestHash: 'ff',
          timestampMillis: String(T),
        },
      },
    ],
    [
      'a stale token',
      {
        requestDetails: {
          requestPackageName: 'app.earshot',
          requestHash: createHash('sha256').update(data).digest('hex'),
          timestampMillis: String(T - 11 * 60_000),
        },
      },
    ],
  ])('rejects %s', async (_name, over) => {
    const { v } = setup(() => Response.json(verdict(over)));
    expect(await v.verify('android', att, data)).toBe('invalid');
  });
});

describe('AppAttestVerifier', () => {
  const dir = join(import.meta.dirname, 'fixtures', 'appattest');
  const fx = JSON.parse(readFileSync(join(dir, 'attestation.json'), 'utf8')) as {
    appId: string;
    keyId: string;
    token: string;
  };
  const rootPem = readFileSync(join(dir, 'root.pem'), 'utf8');
  const data = attestationRequestData('ios', '1.0.0');
  const att = { kind: 'app_attest' as const, token: fx.token, keyId: fx.keyId };
  const make = (over: Partial<ConstructorParameters<typeof AppAttestVerifier>[0]> = {}) =>
    new AppAttestVerifier({
      appId: fx.appId,
      environment: 'development',
      clock: new FakeClock(T),
      rootPem,
      ...over,
    });

  it('accepts an attestation object that chains to the trusted root', async () => {
    expect(await make().verify('ios', att, data)).toBe('ok');
  });
  it('rejects it against the Apple root (the default)', async () => {
    const apple = new AppAttestVerifier({
      appId: fx.appId,
      environment: 'development',
      clock: new FakeClock(T),
    });
    expect(await apple.verify('ios', att, data)).toBe('invalid');
  });
  it('rejects other request data (nonce mismatch)', async () => {
    expect(await make().verify('ios', att, attestationRequestData('ios', '9.9.9'))).toBe('invalid');
  });
  it('rejects another key id, or none', async () => {
    const other = Buffer.alloc(32, 1).toString('base64');
    expect(await make().verify('ios', { ...att, keyId: other }, data)).toBe('invalid');
    expect(await make().verify('ios', { kind: 'app_attest', token: fx.token }, data)).toBe(
      'invalid',
    );
  });
  it('rejects another App ID', async () => {
    expect(await make({ appId: 'ZZZZZ99999.other' }).verify('ios', att, data)).toBe('invalid');
  });
  it('rejects a development key when production is expected', async () => {
    expect(await make({ environment: 'production' }).verify('ios', att, data)).toBe('invalid');
  });
  it('rejects certificates outside their validity', async () => {
    const v = make({ clock: new FakeClock(Date.UTC(2200, 0, 1)) });
    expect(await v.verify('ios', att, data)).toBe('invalid');
  });
  it('rejects garbage instead of throwing', async () => {
    expect(await make().verify('ios', { ...att, token: 'bm90IGNib3I=' }, data)).toBe('invalid');
    expect(await make().verify('ios', { ...att, token: '' }, data)).toBe('invalid');
  });
});

describe('decodeCbor', () => {
  it('decodes maps, arrays, text, bytes and integers', () => {
    // {"a": [1, h'0203'], "b": "hi"}
    const v = decodeCbor(Buffer.from('a2616182014202036162626869', 'hex'));
    expect(v).toEqual({ a: [1, Buffer.from([2, 3])], b: 'hi' });
  });
  it('rejects truncated input, trailing bytes and unsupported types', () => {
    expect(() => decodeCbor(Buffer.from('a26161', 'hex'))).toThrow();
    expect(() => decodeCbor(Buffer.from('0101', 'hex'))).toThrow(/trailing/);
    expect(() => decodeCbor(Buffer.from('f5', 'hex'))).toThrow(/major type/);
  });
});
