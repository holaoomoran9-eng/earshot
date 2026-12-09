import { EARSHOT_SERVICE_UUID, decodePayload, encodePayload } from '@earshot/protocol';

describe('@earshot/protocol in the app bundle', () => {
  it('is importable and round-trips a payload', () => {
    expect(EARSHOT_SERVICE_UUID).toHaveLength(36);
    expect(decodePayload(encodePayload('0123456789abcdef0123'))).toBe('0123456789abcdef0123');
  });
});
