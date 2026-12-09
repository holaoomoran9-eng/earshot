import { describe, expect, it } from 'vitest';
import { HealthResponse } from '@earshot/protocol';
import { buildApp } from '../src/app.ts';
import { call, testConfig, useHarness } from './helpers.ts';

describe('GET /v1/health', () => {
  const h = useHarness();

  it('answers ok without authentication', async () => {
    const res = await call(h, 'GET', '/v1/health');
    expect(res.statusCode).toBe(200);
    expect(HealthResponse.parse(res.json())).toEqual({ status: 'ok' });
  });

  it('answers unknown routes with the error envelope', async () => {
    const res = await call(h, 'GET', '/v1/nope');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'not_found', message: 'Not found' } });
  });

  it('refuses musicbrainz mode until Milestone 5', async () => {
    await expect(
      buildApp({
        config: testConfig({ CATALOG_MODE: 'musicbrainz', MB_USER_AGENT: 'x' }),
        db: h.db,
      }),
    ).rejects.toThrow(/Milestone 5/);
  });
});
