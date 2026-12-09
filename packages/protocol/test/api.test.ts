import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NowPlayingRequest,
  ResolveRequest,
  checkExample,
  cleanTrackText,
  endpoints,
} from '../src/index.ts';

const dir = join(import.meta.dirname, '..', 'api-examples');

describe('api-examples', () => {
  it('has exactly one example per endpoint', () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort();
    expect(files).toEqual(endpoints.map((e) => `${e.id}.json`).sort());
  });
  for (const def of endpoints) {
    it(`${def.id} example matches its schemas`, () => {
      checkExample(def, JSON.parse(readFileSync(join(dir, `${def.id}.json`), 'utf8')));
    });
  }
  it('there are eleven endpoints', () => expect(endpoints).toHaveLength(11));
});

describe('track text cleaning (SPEC §7)', () => {
  it('normalises to NFC, strips control characters and trims', () => {
    expect(cleanTrackText('  Café\u0000 \n')).toBe('Café');
  });
  it('rejects text that is empty after cleaning', () => {
    expect(NowPlayingRequest.safeParse({ title: ' \u0007 ', artist: 'A' }).success).toBe(false);
  });
  it('accepts 200 characters and rejects 201', () => {
    expect(NowPlayingRequest.safeParse({ title: 'x'.repeat(200), artist: 'A' }).success).toBe(true);
    expect(NowPlayingRequest.safeParse({ title: 'x'.repeat(201), artist: 'A' }).success).toBe(
      false,
    );
  });
  it('bounds durationMs to 30 s – 20 min', () => {
    const base = { title: 'T', artist: 'A' };
    expect(NowPlayingRequest.safeParse({ ...base, durationMs: 29_999 }).success).toBe(false);
    expect(NowPlayingRequest.safeParse({ ...base, durationMs: 1_200_001 }).success).toBe(false);
    expect(NowPlayingRequest.safeParse({ ...base, durationMs: 30_000 }).success).toBe(true);
  });
  it('limits a resolve call to 20 sightings', () => {
    const s = { token: '0123456789abcdef0123', seenAt: '2026-12-09T12:00:00.000Z' };
    expect(ResolveRequest.safeParse({ sightings: Array(20).fill(s) }).success).toBe(true);
    expect(ResolveRequest.safeParse({ sightings: Array(21).fill(s) }).success).toBe(false);
  });
});
