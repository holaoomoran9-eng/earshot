import { describe, expect, it } from 'vitest';
import { FakeClock } from '../src/clock.ts';
import { MusicBrainzClient, pickMatch } from '../src/services/musicbrainz.ts';
import { FakeMusicBrainz, coverFound, json, unavailable } from './fakeMusicBrainz.ts';
import { TEST_MB_USER_AGENT } from './helpers.ts';

function setup() {
  const mb = new FakeMusicBrainz(new FakeClock());
  const client = new MusicBrainzClient(TEST_MB_USER_AGENT, mb.fetch);
  return { mb, client };
}

async function searchAndPick(fixtureName: string, artist: string, title: string) {
  const { mb, client } = setup();
  mb.search = () => json(fixtureName);
  const out = await client.searchRecording(artist, title);
  if (out.kind !== 'ok') throw new Error(`expected ok, got ${out.kind}`);
  return pickMatch(out.recordings, artist);
}

describe('MusicBrainzClient on recorded responses', () => {
  it('sends one recording search with the User-Agent and a quoted query without suffixes', async () => {
    const { mb, client } = setup();
    mb.search = () => json('match-teardrop');
    await client.searchRecording('Massive Attack', 'Teardrop - Remastered 2011');
    expect(mb.calls).toHaveLength(1);
    const call = mb.calls[0]!;
    expect(call.method).toBe('GET');
    expect(call.userAgent).toBe(TEST_MB_USER_AGENT);
    const url = new URL(call.url);
    expect(url.origin + url.pathname).toBe('https://musicbrainz.org/ws/2/recording');
    expect(url.searchParams.get('fmt')).toBe('json');
    expect(url.searchParams.get('query')).toBe('recording:"Teardrop" AND artist:"Massive Attack"');
  });

  it('escapes quotes and backslashes in the query', () => {
    const url = new URL(MusicBrainzClient.searchUrl('A "B" \\ C', 'Say "Hi"'));
    expect(url.searchParams.get('query')).toBe(
      'recording:"Say \\"Hi\\"" AND artist:"A \\"B\\" \\\\ C"',
    );
  });

  it('match: score 100 and the same artist give catalogue text, preferring the album release', async () => {
    expect(
      await searchAndPick('match-teardrop', 'MASSIVE ATTACK', 'teardrop (remastered)'),
    ).toEqual({
      title: 'Teardrop',
      artist: 'Massive Attack',
      album: 'Mezzanine',
      recordingId: '8f4a5a76-2f4c-4f4e-9c3e-5b7b0a3d1c01',
      releaseId: '6b2f4d58-7e0a-4c1b-9d3e-2f4a6b8c0d41',
    });
  });

  it('low score: a top result under 90 is refused', async () => {
    expect(
      await searchAndPick('low-score', 'Unknown Bedroom Artist', 'Late Night Tape 4'),
    ).toBeNull();
  });

  it('artist mismatch: a top result by another artist is refused, even when a lower one matches', async () => {
    expect(await searchAndPick('artist-mismatch', 'Massive Attack', 'Teardrop')).toBeNull();
  });

  it('no result: an empty search is refused', async () => {
    expect(await searchAndPick('no-results', 'Massive Attack', 'Teardrop')).toBeNull();
  });

  it('featured artists: a player listing every artist matches the full catalogue credit', async () => {
    const m = await searchAndPick(
      'match-featured',
      'Daft Punk, Pharrell Williams, Nile Rodgers',
      'Get Lucky',
    );
    expect(m).toMatchObject({
      title: 'Get Lucky',
      artist: 'Daft Punk feat. Pharrell Williams & Nile Rodgers',
      album: 'Random Access Memories', // not the compilation listed first
    });
    expect(
      await searchAndPick('match-featured', 'Daft Punk feat. Pharrell Williams', 'Get Lucky'),
    ).not.toBeNull();
  });

  it('non-Latin: an artist alias matches, and the catalogue name is kept in its script', async () => {
    expect(await searchAndPick('match-alias', 'Kenshi Yonezu', 'Lemon')).toMatchObject({
      title: 'Lemon',
      artist: '米津玄師',
    });
    expect(await searchAndPick('match-alias', '米津玄師', 'Lemon')).not.toBeNull();
  });

  it('503: reported as unavailable, with Retry-After when sent', async () => {
    const { mb, client } = setup();
    mb.search = () => unavailable(7);
    expect(await client.searchRecording('Massive Attack', 'Teardrop')).toEqual({
      kind: 'unavailable',
      retryAfterMs: 7000,
    });
    mb.search = () => unavailable();
    expect(await client.searchRecording('Massive Attack', 'Teardrop')).toEqual({
      kind: 'unavailable',
    });
  });

  it('a network error or a malformed body is unavailable; a 400 is no result', async () => {
    const { mb, client } = setup();
    mb.search = () => {
      throw new TypeError('fetch failed');
    };
    expect((await client.searchRecording('A', 'B')).kind).toBe('unavailable');
    mb.search = () => new Response('<html>', { status: 200 });
    expect((await client.searchRecording('A', 'B')).kind).toBe('unavailable');
    mb.search = () => new Response('{}', { status: 400 });
    expect(await client.searchRecording('A', 'B')).toEqual({ kind: 'ok', recordings: [] });
  });

  it('cover art: one HEAD, redirect not followed; present, missing (404) and 503', async () => {
    const { mb, client } = setup();
    const id = '6b2f4d58-7e0a-4c1b-9d3e-2f4a6b8c0d41';
    const url = `https://coverartarchive.org/release/${id}/front-250`;
    mb.cover = coverFound;
    expect(await client.coverArt(id)).toEqual({ kind: 'found', url });
    expect(mb.calls[0]).toMatchObject({
      method: 'HEAD',
      url,
      userAgent: TEST_MB_USER_AGENT,
      redirect: 'manual',
    });
    mb.cover = () => new Response(null, { status: 200 });
    expect(await client.coverArt(id)).toEqual({ kind: 'found', url });
    mb.cover = () => new Response(null, { status: 404 });
    expect(await client.coverArt(id)).toEqual({ kind: 'missing' });
    mb.cover = () => new Response(null, { status: 503 });
    expect(await client.coverArt(id)).toEqual({ kind: 'unavailable' });
  });
});
