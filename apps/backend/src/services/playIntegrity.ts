import { createHash, createSign } from 'node:crypto';
import type { Attestation } from '@earshot/protocol';
import type { Clock } from '../clock.ts';
import type { ServiceAccount } from '../config.ts';
import type { AttestationVerdict, AttestationVerifier, Platform } from './attestation.ts';

/**
 * Play Integrity check for Android registrations (SPEC §12 M6). Minimal implementation:
 * 1. Gets an OAuth access token for the service account (JWT bearer grant, scope `playintegrity`).
 * 2. Sends the client's token to Google's `decodeIntegrityToken` for `packageName`.
 * 3. Accepts only when the verdict names this package, the app is `PLAY_RECOGNIZED`, the device
 *    `MEETS_DEVICE_INTEGRITY`, the `requestHash` is the SHA-256 of the request data, and the token
 *    is at most 10 minutes old.
 *
 * Never called from tests or CI (SPEC §13): tests pass a fake `fetch`. Not yet exercised against a
 * real Play Console project; see docs/HUMAN_TODO.md.
 */
export const PLAY_INTEGRITY_MAX_AGE_MS = 10 * 60_000;
const SCOPE = 'https://www.googleapis.com/auth/playintegrity';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 10_000;

export interface PlayIntegrityOptions {
  packageName: string;
  account: ServiceAccount;
  clock: Clock;
  fetch?: typeof fetch;
}

interface Verdict {
  tokenPayloadExternal?: {
    requestDetails?: {
      requestPackageName?: string;
      requestHash?: string;
      timestampMillis?: string;
    };
    appIntegrity?: { appRecognitionVerdict?: string; packageName?: string };
    deviceIntegrity?: { deviceRecognitionVerdict?: string[] };
  };
}

export class PlayIntegrityVerifier implements AttestationVerifier {
  private readonly fetch: typeof fetch;
  private access: { token: string; expiresAt: number } | null = null;

  constructor(private readonly o: PlayIntegrityOptions) {
    this.fetch = o.fetch ?? globalThis.fetch;
  }

  async verify(
    _platform: Platform,
    attestation: Attestation,
    requestData: string,
  ): Promise<AttestationVerdict> {
    const res = await this.fetch(
      `https://playintegrity.googleapis.com/v1/${encodeURIComponent(this.o.packageName)}:decodeIntegrityToken`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await this.accessToken()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ integrity_token: attestation.token }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    // Google answers 400 for a token that is malformed or not for this app.
    if (res.status === 400) return 'invalid';
    if (!res.ok) throw new Error(`decodeIntegrityToken answered ${res.status}`);
    return this.judge((await res.json()) as Verdict, requestData);
  }

  /** The verdict rules, separate so they can be tested without any network. */
  judge(verdict: Verdict, requestData: string): AttestationVerdict {
    const p = verdict.tokenPayloadExternal;
    const pkg = this.o.packageName;
    const expectedHash = createHash('sha256').update(requestData, 'utf8').digest('hex');
    const at = Number(p?.requestDetails?.timestampMillis);
    const age = this.o.clock.now().getTime() - at;
    const ok =
      p?.requestDetails?.requestPackageName === pkg &&
      p.appIntegrity?.packageName === pkg &&
      p.appIntegrity.appRecognitionVerdict === 'PLAY_RECOGNIZED' &&
      (p.deviceIntegrity?.deviceRecognitionVerdict ?? []).includes('MEETS_DEVICE_INTEGRITY') &&
      p.requestDetails.requestHash === expectedHash &&
      Number.isFinite(at) &&
      age >= -60_000 &&
      age <= PLAY_INTEGRITY_MAX_AGE_MS;
    return ok ? 'ok' : 'invalid';
  }

  private async accessToken(): Promise<string> {
    const now = this.o.clock.now().getTime();
    if (this.access && this.access.expiresAt > now + 60_000) return this.access.token;
    const iat = Math.floor(now / 1000);
    const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
      iss: this.o.account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    })}`;
    const signature = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(this.o.account.private_key)
      .toString('base64url');
    const res = await this.fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Google OAuth answered ${res.status}`);
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('Google OAuth gave no access token');
    this.access = { token: body.access_token, expiresAt: now + (body.expires_in ?? 3600) * 1000 };
    return body.access_token;
  }
}
