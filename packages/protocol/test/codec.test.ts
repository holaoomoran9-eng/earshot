import { describe, expect, it } from 'vitest';
import vectors from '../test-vectors.json' with { type: 'json' };
import {
  EARSHOT_HELLO_CHAR_UUID,
  EARSHOT_SERVICE_UUID,
  EARSHOT_TOKEN_CHAR_UUID,
  LEGACY_ADV_MAX_BYTES,
  PAYLOAD_BYTES,
  androidAdvertisingData,
  androidScanResponse,
  bytesToHex,
  decodePayload,
  encodePayload,
  hexToBytes,
  slotOf,
} from '../src/index.ts';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('identifiers', () => {
  it('are three distinct lowercase version-4 UUIDs', () => {
    const ids = [EARSHOT_SERVICE_UUID, EARSHOT_TOKEN_CHAR_UUID, EARSHOT_HELLO_CHAR_UUID];
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(3);
  });
  it('match the test vectors', () => {
    expect(vectors.serviceUuid).toBe(EARSHOT_SERVICE_UUID);
  });
});

describe('payload codec against test-vectors.json', () => {
  it('has at least three payload vectors', () => {
    expect(vectors.payloads.length).toBeGreaterThanOrEqual(3);
  });
  for (const v of vectors.payloads) {
    it(`encodes and decodes ${v.token}`, () => {
      const bytes = encodePayload(v.token);
      expect(bytes.length).toBe(PAYLOAD_BYTES);
      expect(bytesToHex(bytes)).toBe(v.payload);
      expect(decodePayload(hexToBytes(v.payload))).toBe(v.token);
    });
    it(`builds the Android scan response for ${v.token} within 31 bytes`, () => {
      const sr = androidScanResponse(v.token);
      expect(bytesToHex(sr)).toBe(v.androidScanResponse);
      expect(sr.length).toBe(29);
      expect(sr.length).toBeLessThanOrEqual(LEGACY_ADV_MAX_BYTES);
    });
  }
  for (const v of vectors.invalid) {
    it(`rejects a payload: ${v.reason}`, () => {
      expect(decodePayload(hexToBytes(v.bytes))).toBeNull();
    });
  }
  it('builds the Android advertising data (21 bytes)', () => {
    const adv = androidAdvertisingData();
    expect(bytesToHex(adv)).toBe(vectors.androidAdvertisingData);
    expect(adv.length).toBe(21);
  });
  it('refuses tokens that are not 20 lowercase hex characters', () => {
    expect(() => encodePayload('ABCDEF0123456789ABCD')).toThrow();
    expect(() => encodePayload('abc')).toThrow();
  });
});

describe('slots', () => {
  it('align to UTC quarter-hours', () => {
    expect(slotOf(0)).toBe(0);
    expect(slotOf(899)).toBe(0);
    expect(slotOf(900)).toBe(1);
    expect(slotOf(Date.UTC(2026, 11, 9, 12, 15) / 1000)).toBe(
      Date.UTC(2026, 11, 9, 12, 15) / 900_000,
    );
  });
});
