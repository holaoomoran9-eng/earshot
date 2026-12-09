import {
  EARSHOT_SERVICE_UUID,
  LEGACY_ADV_MAX_BYTES,
  PAYLOAD_BYTES,
  PROTOCOL_VERSION,
  TOKEN_BYTES,
  TOKEN_HEX_LENGTH,
} from './constants.ts';

const HEX_TOKEN = new RegExp(`^[0-9a-f]{${TOKEN_HEX_LENGTH}}$`);

export function isTokenHex(value: string): boolean {
  return HEX_TOKEN.test(value);
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error('invalid hex');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Payload = version byte (0x01) followed by the 10-byte token. */
export function encodePayload(tokenHex: string): Uint8Array {
  if (!isTokenHex(tokenHex)) throw new Error('token must be 20 lowercase hex characters');
  const out = new Uint8Array(PAYLOAD_BYTES);
  out[0] = PROTOCOL_VERSION;
  out.set(hexToBytes(tokenHex), 1);
  return out;
}

/** Returns the token in hex, or null for a wrong length or an unknown version. */
export function decodePayload(bytes: Uint8Array): string | null {
  if (bytes.length !== PAYLOAD_BYTES) return null;
  if (bytes[0] !== PROTOCOL_VERSION) return null;
  return bytesToHex(bytes.subarray(1, 1 + TOKEN_BYTES));
}

/** 128-bit UUID in the little-endian byte order used inside BLE advertising structures. */
export function uuidToLeBytes(uuid: string): Uint8Array {
  const be = hexToBytes(uuid.replace(/-/g, ''));
  if (be.length !== 16) throw new Error('invalid uuid');
  return be.reverse();
}

const AD_TYPE_FLAGS = 0x01;
const AD_TYPE_COMPLETE_128_UUIDS = 0x07;
const AD_TYPE_SERVICE_DATA_128 = 0x21;
/** LE General Discoverable, BR/EDR not supported. */
const FLAGS_VALUE = 0x06;

function adStructure(type: number, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(2 + data.length);
  out[0] = 1 + data.length;
  out[1] = type;
  out.set(data, 2);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Android advertising data: flags + complete list of 128-bit service UUIDs (SPEC §5). */
export function androidAdvertisingData(serviceUuid: string = EARSHOT_SERVICE_UUID): Uint8Array {
  const out = concat(
    adStructure(AD_TYPE_FLAGS, Uint8Array.of(FLAGS_VALUE)),
    adStructure(AD_TYPE_COMPLETE_128_UUIDS, uuidToLeBytes(serviceUuid)),
  );
  assertLegacySize(out);
  return out;
}

/** Android scan response: service data for the Earshot UUID carrying the 11-byte payload. */
export function androidScanResponse(
  tokenHex: string,
  serviceUuid: string = EARSHOT_SERVICE_UUID,
): Uint8Array {
  const out = adStructure(
    AD_TYPE_SERVICE_DATA_128,
    concat(uuidToLeBytes(serviceUuid), encodePayload(tokenHex)),
  );
  assertLegacySize(out);
  return out;
}

function assertLegacySize(bytes: Uint8Array): void {
  if (bytes.length > LEGACY_ADV_MAX_BYTES) {
    throw new Error(`advertising structure is ${bytes.length} bytes, max ${LEGACY_ADV_MAX_BYTES}`);
  }
}

/** Slot index for a unix time in seconds: floor(t / 900), aligned to UTC quarter-hours. */
export function slotOf(unixSeconds: number, slotSeconds = 900): number {
  return Math.floor(unixSeconds / slotSeconds);
}
