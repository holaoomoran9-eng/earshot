import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { FakeClock } from '../src/clock.ts';
import { MemoryRateLimiter } from '../src/services/rateLimit.ts';
import { T0, call, sightingAt, testConfig, useHarness } from './helpers.ts';

const h = useHarness();

describe('logs (SPEC §8)', () => {
  it('never contain request bodies, tokens, secrets or IP addresses', async () => {
    let out = '';
    const stream = new Writable({
      write(chunk, _enc, cb) {
        out += String(chunk);
        cb();
      },
    });
    await h.app.close();
    h.app = await buildApp({
      config: testConfig(),
      db: h.db,
      clock: new FakeClock(T0),
      limiter: new MemoryRateLimiter(),
      logStream: stream,
    });
    const ip = '198.51.100.77';
    const reg = await call(h, 'POST', '/v1/devices', {
      ip,
      body: { platform: 'android', appVersion: '0.1.0', ageConfirmed: true },
    });
    const secret = reg.json<{ secret: string }>().secret;
    const tokens = (await call(h, 'POST', '/v1/tokens', { secret, ip })).json<{
      tokens: { token: string; validFrom: string }[];
    }>().tokens;
    await call(h, 'PUT', '/v1/now-playing', {
      secret,
      ip,
      body: { title: 'Secret Song', artist: 'Hidden Band' },
    });
    await call(h, 'POST', '/v1/encounters/resolve', {
      secret,
      ip,
      body: { sightings: [sightingAt(tokens, T0)] },
    });
    await call(h, 'POST', '/v1/reactions', {
      secret,
      ip,
      body: { encounterRef: 'x'.repeat(40), kind: 'love' },
    });

    expect(out).toContain('incoming request'); // request logging was captured
    for (const forbidden of [
      ip,
      secret,
      tokens[0]!.token,
      'Secret Song',
      'Hidden Band',
      'x'.repeat(40),
      'Bearer',
    ]) {
      expect(out).not.toContain(forbidden);
    }
    expect(out).not.toMatch(/remoteAddress|"ip"/);
  });
});
