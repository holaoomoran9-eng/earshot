import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { DEVICE_SECRET_BYTES, TOKEN_BYTES } from '@earshot/protocol';

export function newDeviceSecret(): string {
  return randomBytes(DEVICE_SECRET_BYTES).toString('base64url');
}

/** Only the SHA-256 of a device secret is stored (SPEC §7). */
export function hashSecret(secret: string): Buffer {
  return createHash('sha256').update(secret, 'utf8').digest();
}

export function newBeaconToken(): string {
  return randomBytes(TOKEN_BYTES).toString('hex');
}

/** Keyed hash for dedupe_keys (SPEC §8). Parts are joined with a separator that cannot occur in them. */
export function dedupeKey(key: Buffer, ...parts: string[]): Buffer {
  return createHmac('sha256', key).update(parts.join('\u0000'), 'utf8').digest();
}

export function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export interface EncounterRefPayload {
  observed: string;
  observer: string;
  track: { title: string; artist: string };
  /** Unix seconds. */
  exp: number;
}

const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/**
 * AES-256-GCM over the JSON payload, then base64url(nonce || ciphertext || tag) (SPEC §7).
 * The nonce is random, so two references to the same person never look alike.
 */
export function sealEncounterRef(key: Buffer, payload: EncounterRefPayload): string {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, ct, cipher.getAuthTag()]).toString('base64url');
}

/** Returns null for anything that does not decrypt and parse. */
export function openEncounterRef(key: Buffer, ref: string): EncounterRefPayload | null {
  try {
    const raw = Buffer.from(ref, 'base64url');
    if (raw.length <= NONCE_BYTES + TAG_BYTES) return null;
    const nonce = raw.subarray(0, NONCE_BYTES);
    const tag = raw.subarray(raw.length - TAG_BYTES);
    const ct = raw.subarray(NONCE_BYTES, raw.length - TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    const p = JSON.parse(json) as EncounterRefPayload;
    if (
      typeof p.observed !== 'string' ||
      typeof p.observer !== 'string' ||
      typeof p.exp !== 'number' ||
      typeof p.track?.title !== 'string' ||
      typeof p.track?.artist !== 'string'
    ) {
      return null;
    }
    return p;
  } catch {
    return null;
  }
}
