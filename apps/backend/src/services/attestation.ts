import type { Attestation } from '@earshot/protocol';
import type { Clock } from '../clock.ts';
import { type Config, parseServiceAccount } from '../config.ts';
import { AppAttestVerifier } from './appAttest.ts';
import { PlayIntegrityVerifier } from './playIntegrity.ts';

/**
 * Device attestation on registration (SPEC §10 "scraper" threat, §12 M6). Behind the
 * `ATTESTATION_REQUIRED` flag; when the flag is off no verifier is built or called.
 */
export type Platform = 'android' | 'ios';
export type AttestationVerdict = 'ok' | 'invalid';

export interface AttestationVerifier {
  /**
   * Checks that `attestation` comes from a genuine Earshot build on a genuine device and is bound
   * to `requestData` (`attestationRequestData(platform, appVersion)` from the protocol package).
   * Answers `invalid` for anything a client could have forged or got wrong. Throws only when the
   * check could not be made (provider unreachable), so registration fails closed with a 500.
   */
  verify(
    platform: Platform,
    attestation: Attestation,
    requestData: string,
  ): Promise<AttestationVerdict>;
}

/** Sends Android to Play Integrity and iPhone to App Attest; a kind on the wrong platform is invalid. */
export class PlatformAttestationVerifier implements AttestationVerifier {
  constructor(
    private readonly android: AttestationVerifier,
    private readonly ios: AttestationVerifier,
  ) {}

  verify(platform: Platform, attestation: Attestation, requestData: string) {
    if (platform === 'android' && attestation.kind === 'play_integrity')
      return this.android.verify(platform, attestation, requestData);
    if (platform === 'ios' && attestation.kind === 'app_attest')
      return this.ios.verify(platform, attestation, requestData);
    return Promise.resolve<AttestationVerdict>('invalid');
  }
}

/** The real verifiers, from the environment. `config.ts` guarantees the variables when the flag is on. */
export function attestationVerifierFor(config: Config, clock: Clock): AttestationVerifier {
  const account = config.PLAY_INTEGRITY_SERVICE_ACCOUNT
    ? parseServiceAccount(config.PLAY_INTEGRITY_SERVICE_ACCOUNT)
    : null;
  if (!config.PLAY_INTEGRITY_PACKAGE_NAME || !account || !config.APP_ATTEST_APP_ID) {
    throw new Error(
      'ATTESTATION_REQUIRED is true but the attestation verifiers are not configured',
    );
  }
  return new PlatformAttestationVerifier(
    new PlayIntegrityVerifier({ packageName: config.PLAY_INTEGRITY_PACKAGE_NAME, account, clock }),
    new AppAttestVerifier({
      appId: config.APP_ATTEST_APP_ID,
      environment: config.APP_ATTEST_ENVIRONMENT,
      clock,
    }),
  );
}

/**
 * What makes an attestation single-use: the App Attest key (one key per install) or the Play
 * Integrity token itself. Stored only as a keyed hash in `dedupe_keys`.
 */
export function attestationUseKey(a: Attestation): string[] {
  return ['attestation', a.kind, a.kind === 'app_attest' && a.keyId ? a.keyId : a.token];
}
