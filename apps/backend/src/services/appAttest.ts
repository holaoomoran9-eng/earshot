import { X509Certificate, createHash } from 'node:crypto';
import type { Attestation } from '@earshot/protocol';
import type { Clock } from '../clock.ts';
import type { AttestationVerdict, AttestationVerifier, Platform } from './attestation.ts';

/**
 * App Attest check for iPhone registrations (SPEC §12 M6), following Apple's "Validating apps that
 * connect to your server" steps for an attestation object:
 * 1. The certificate chain in `x5c` leads to the Apple App Attestation Root CA and is valid now.
 * 2. The nonce extension (OID 1.2.840.113635.100.8.2) of the leaf equals
 *    SHA-256(authData || SHA-256(requestData)).
 * 3. SHA-256 of the leaf's public key equals `keyId`, and so does the credential id in authData.
 * 4. authData's RP id hash is SHA-256 of the App ID, its counter is 0, and its AAGUID names the
 *    configured environment.
 * The receipt is not sent to Apple (no fraud-risk metric yet). Makes no network call. Tested with a
 * test root CA (test/fixtures/appattest); not yet exercised with a real iPhone, see HUMAN_TODO.
 */

/**
 * Apple App Attestation Root CA, from
 * https://www.apple.com/certificateauthority/Apple_App_Attestation_Root_CA.pem
 * SHA-256 fingerprint 1C:B9:82:3B:A2:8B:A6:AD:2D:33:A0:06:94:1D:E2:AE:4F:51:3E:F1:D4:E8:31:B9:F7:E0:FA:7B:62:42:C9:32
 */
export const APPLE_APP_ATTESTATION_ROOT_CA = `-----BEGIN CERTIFICATE-----
MIICITCCAaegAwIBAgIQC/O+DvHN0uD7jG5yH2IXmDAKBggqhkjOPQQDAzBSMSYw
JAYDVQQDDB1BcHBsZSBBcHAgQXR0ZXN0YXRpb24gUm9vdCBDQTETMBEGA1UECgwK
QXBwbGUgSW5jLjETMBEGA1UECAwKQ2FsaWZvcm5pYTAeFw0yMDAzMTgxODMyNTNa
Fw00NTAzMTUwMDAwMDBaMFIxJjAkBgNVBAMMHUFwcGxlIEFwcCBBdHRlc3RhdGlv
biBSb290IENBMRMwEQYDVQQKDApBcHBsZSBJbmMuMRMwEQYDVQQIDApDYWxpZm9y
bmlhMHYwEAYHKoZIzj0CAQYFK4EEACIDYgAERTHhmLW07ATaFQIEVwTtT4dyctdh
NbJhFs/Ii2FdCgAHGbpphY3+d8qjuDngIN3WVhQUBHAoMeQ/cLiP1sOUtgjqK9au
Yen1mMEvRq9Sk3Jm5X8U62H+xTD3FE9TgS41o0IwQDAPBgNVHRMBAf8EBTADAQH/
MB0GA1UdDgQWBBSskRBTM72+aEH/pwyp5frq5eWKoTAOBgNVHQ8BAf8EBAMCAQYw
CgYIKoZIzj0EAwMDaAAwZQIwQgFGnByvsiVbpTKwSga0kP0e8EeDS4+sQmTvb7vn
53O5+FRXgeLhpJ06ysC5PrOyAjEAp5U4xDgEgllF7En3VcE3iexZZtKeYnpqtijV
oyFraWVIyd/dganmrduC1bmTBGwD
-----END CERTIFICATE-----
`;

const AAGUID = {
  production: Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]),
  development: Buffer.from('appattestdevelop'),
};
/** DER of OID 1.2.840.113635.100.8.2. */
const NONCE_OID = Buffer.from('06092a864886f763640802', 'hex');

export interface AppAttestOptions {
  appId: string;
  environment: 'production' | 'development';
  clock: Clock;
  /** Test hook: trust this root instead of Apple's. */
  rootPem?: string;
}

export class AppAttestVerifier implements AttestationVerifier {
  private readonly root: X509Certificate;

  constructor(private readonly o: AppAttestOptions) {
    this.root = new X509Certificate(o.rootPem ?? APPLE_APP_ATTESTATION_ROOT_CA);
  }

  verify(_platform: Platform, a: Attestation, requestData: string): Promise<AttestationVerdict> {
    try {
      return Promise.resolve(this.check(a, requestData) ? 'ok' : 'invalid');
    } catch {
      // Malformed CBOR, DER or certificates: the client sent something that is not an attestation.
      return Promise.resolve('invalid');
    }
  }

  private check(a: Attestation, requestData: string): boolean {
    if (!a.keyId) return false;
    const keyId = Buffer.from(a.keyId, 'base64');
    const obj = decodeCbor(Buffer.from(a.token, 'base64')) as {
      fmt?: unknown;
      attStmt?: { x5c?: unknown };
      authData?: unknown;
    };
    if (obj?.fmt !== 'apple-appattest' || !Buffer.isBuffer(obj.authData)) return false;
    const x5c = obj.attStmt?.x5c;
    if (!Array.isArray(x5c) || x5c.length < 2 || !x5c.every((c) => Buffer.isBuffer(c)))
      return false;

    // 1. Chain leaf → intermediate → root, each valid at the current time.
    const leaf = new X509Certificate(x5c[0] as Buffer);
    const intermediate = new X509Certificate(x5c[1] as Buffer);
    const now = this.o.clock.now().getTime();
    const valid = (c: X509Certificate) =>
      Date.parse(c.validFrom) <= now && now <= Date.parse(c.validTo);
    if (
      !valid(leaf) ||
      !valid(intermediate) ||
      !valid(this.root) ||
      !leaf.verify(intermediate.publicKey) ||
      !intermediate.verify(this.root.publicKey) ||
      !leaf.checkIssued(intermediate) ||
      !intermediate.checkIssued(this.root)
    ) {
      return false;
    }

    // 2. Nonce bound to authData and the request data.
    const authData = obj.authData;
    const clientDataHash = sha256(Buffer.from(requestData, 'utf8'));
    const nonce = sha256(Buffer.concat([authData, clientDataHash]));
    const certNonce = leafNonce(Buffer.from(leaf.raw));
    if (!certNonce || !certNonce.equals(nonce)) return false;

    // 3. The attested key is the one the client names.
    const jwk = leaf.publicKey.export({ format: 'jwk' });
    if (!jwk.x || !jwk.y) return false;
    const point = Buffer.concat([
      Buffer.from([4]),
      Buffer.from(jwk.x, 'base64url'),
      Buffer.from(jwk.y, 'base64url'),
    ]);
    if (!sha256(point).equals(keyId)) return false;

    // 4. authData: rpIdHash(32) flags(1) counter(4) aaguid(16) credIdLen(2) credId(...).
    if (authData.length < 55) return false;
    const rpIdHash = authData.subarray(0, 32);
    const counter = authData.readUInt32BE(33);
    const aaguid = authData.subarray(37, 53);
    const credLen = authData.readUInt16BE(53);
    const credId = authData.subarray(55, 55 + credLen);
    return (
      rpIdHash.equals(sha256(Buffer.from(this.o.appId, 'utf8'))) &&
      counter === 0 &&
      aaguid.equals(AAGUID[this.o.environment]) &&
      credId.length === credLen &&
      credId.equals(keyId)
    );
  }
}

function sha256(b: Buffer): Buffer {
  return createHash('sha256').update(b).digest();
}

// --- Minimal DER reading for the nonce extension ----------------------------------------------

interface Tlv {
  tag: number;
  value: Buffer;
  next: number;
}

function readTlv(buf: Buffer, at: number): Tlv {
  const tag = buf[at]!;
  let len = buf[at + 1]!;
  let p = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error('bad DER length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[p + i]!;
    p += n;
  }
  if (p + len > buf.length) throw new Error('DER overrun');
  return { tag, value: buf.subarray(p, p + len), next: p + len };
}

/**
 * The extension is `SEQUENCE { OID, [critical BOOLEAN], OCTET STRING { SEQUENCE { [1] { OCTET
 * STRING nonce } } } }`. Finds the OID in the certificate DER and reads the value after it.
 */
export function leafNonce(certDer: Buffer): Buffer | null {
  const at = certDer.indexOf(NONCE_OID);
  if (at < 0) return null;
  let t = readTlv(certDer, at + NONCE_OID.length);
  if (t.tag === 0x01) t = readTlv(certDer, t.next);
  if (t.tag !== 0x04) return null;
  const seq = readTlv(t.value, 0);
  if (seq.tag !== 0x30) return null;
  const tagged = readTlv(seq.value, 0);
  if (tagged.tag !== 0xa1) return null;
  const octets = readTlv(tagged.value, 0);
  return octets.tag === 0x04 && octets.value.length === 32 ? Buffer.from(octets.value) : null;
}

// --- Minimal CBOR decoding (maps, arrays, byte and text strings, unsigned ints) ----------------

/** Decodes the subset of CBOR an App Attest attestation object uses. Throws on anything else. */
export function decodeCbor(buf: Buffer): unknown {
  let p = 0;
  const byte = () => {
    if (p >= buf.length) throw new Error('CBOR overrun');
    return buf[p++]!;
  };
  const length = (info: number): number => {
    if (info < 24) return info;
    const n = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
    if (!n) throw new Error('unsupported CBOR length');
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + byte();
    if (!Number.isSafeInteger(v)) throw new Error('CBOR length too large');
    return v;
  };
  const bytes = (n: number) => {
    if (p + n > buf.length) throw new Error('CBOR overrun');
    const b = buf.subarray(p, p + n);
    p += n;
    return Buffer.from(b);
  };
  const item = (depth: number): unknown => {
    if (depth > 16) throw new Error('CBOR too deep');
    const head = byte();
    const major = head >> 5;
    const n = length(head & 0x1f);
    switch (major) {
      case 0:
        return n;
      case 2:
        return bytes(n);
      case 3:
        return bytes(n).toString('utf8');
      case 4:
        return Array.from({ length: n }, () => item(depth + 1));
      case 5: {
        const m = Object.create(null) as Record<string, unknown>;
        for (let i = 0; i < n; i++) {
          const k = item(depth + 1);
          if (typeof k !== 'string') throw new Error('CBOR map key is not text');
          m[k] = item(depth + 1);
        }
        return m;
      }
      default:
        throw new Error(`unsupported CBOR major type ${major}`);
    }
  };
  const v = item(0);
  if (p !== buf.length) throw new Error('trailing CBOR bytes');
  return v;
}
