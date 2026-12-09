import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Clock } from '../src/clock.ts';
import type { FetchLike } from '../src/services/musicbrainz.ts';

const FIXTURES = join(import.meta.dirname, 'fixtures', 'musicbrainz');

/** A recorded MusicBrainz response from `test/fixtures/musicbrainz/` (no live calls, SPEC §11). */
export function fixture(name: string): string {
  return readFileSync(join(FIXTURES, `${name}.json`), 'utf8');
}

export function json(name: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(fixture(name), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

export function unavailable(retryAfterSeconds?: number): Response {
  return json(
    'unavailable-503',
    503,
    retryAfterSeconds !== undefined ? { 'retry-after': String(retryAfterSeconds) } : {},
  );
}

export interface RecordedCall {
  at: number;
  method: string;
  url: string;
  userAgent: string | null;
  redirect: RequestRedirect | undefined;
}

/**
 * Stands in for musicbrainz.org and coverartarchive.org. Tests set `search` and `cover`; every
 * request is recorded with the fake clock's time.
 */
export class FakeMusicBrainz {
  calls: RecordedCall[] = [];
  /** Answers a recording search; receives the Lucene query. */
  search: (query: string) => Response = () => json('no-results');
  /** Answers a cover HEAD; receives the release id. */
  cover: (releaseId: string) => Response = () => new Response(null, { status: 404 });

  constructor(private readonly clock: Clock) {}

  readonly fetch: FetchLike = async (url, init) => {
    const headers = new Headers(init.headers);
    this.calls.push({
      at: this.clock.now().getTime(),
      method: init.method ?? 'GET',
      url,
      userAgent: headers.get('user-agent'),
      redirect: init.redirect,
    });
    const u = new URL(url);
    if (u.hostname === 'musicbrainz.org') return this.search(u.searchParams.get('query') ?? '');
    const m = /^\/release\/([^/]+)\/front-250$/.exec(u.pathname);
    if (u.hostname === 'coverartarchive.org' && m) return this.cover(decodeURIComponent(m[1]!));
    throw new TypeError(`unexpected request to ${url}`);
  };

  get searches(): RecordedCall[] {
    return this.calls.filter((c) => c.url.startsWith('https://musicbrainz.org/'));
  }
}

/** A cover the archive has: it answers with a redirect to the image host. */
export const coverFound = (): Response =>
  new Response(null, {
    status: 307,
    headers: { location: 'https://archive.org/download/mbid-x/mbid-x-250.jpg' },
  });
