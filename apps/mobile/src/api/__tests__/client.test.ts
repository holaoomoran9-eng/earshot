import { ApiClient, ApiError } from '../client';

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return {
      ok: status < 400,
      status,
      text: async () => (body === undefined ? '' : JSON.stringify(body)),
    };
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('ApiClient', () => {
  it('sends the device secret as a bearer token and parses the response', async () => {
    const { f, calls } = fakeFetch(200, { reactions: [], reachedToday: 2, cursor: null });
    const api = new ApiClient({ baseUrl: 'http://x', getSecret: async () => 'sekret', fetch: f });
    const res = await api.inbox(null);
    expect(res.reachedToday).toBe(2);
    expect(calls[0]?.url).toBe('http://x/v1/inbox');
    expect((calls[0]?.init.headers as Record<string, string>).authorization).toBe('Bearer sekret');
  });

  it('turns the error envelope into an ApiError', async () => {
    const { f } = fakeFetch(429, { error: { code: 'rate_limited', message: 'Too many requests' } });
    const api = new ApiClient({ baseUrl: 'http://x', getSecret: async () => 's', fetch: f });
    await expect(api.issueTokens()).rejects.toMatchObject({ status: 429, code: 'rate_limited' });
  });

  it('rejects a response that does not match the schema', async () => {
    const { f } = fakeFetch(200, { results: [{ status: 'ok' }] });
    const api = new ApiClient({ baseUrl: 'http://x', getSecret: async () => 's', fetch: f });
    await expect(
      api.resolve([{ token: '0123456789abcdef0123', seenAt: '2026-12-09T12:00:00.000Z' }]),
    ).rejects.toThrow();
  });

  it('does not call the backend without a secret', async () => {
    const { f, calls } = fakeFetch(200, {});
    const api = new ApiClient({ baseUrl: 'http://x', getSecret: async () => null, fetch: f });
    await expect(api.issueTokens()).rejects.toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(0);
  });
});
