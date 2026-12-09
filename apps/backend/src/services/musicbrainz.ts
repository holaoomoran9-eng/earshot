/**
 * The one place that talks to MusicBrainz and the Cover Art Archive (SPEC §11). Every request
 * carries the `User-Agent` from `MB_USER_AGENT`. Pacing (one request per second) and retries are
 * the queue's job (`catalogQueue.ts`); this class sends exactly one HTTP request per call.
 */
import { normArtist, stripSuffixes } from './normalize.ts';

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const MB_SEARCH_URL = 'https://musicbrainz.org/ws/2/recording';
export const COVER_ART_URL = 'https://coverartarchive.org/release';
/** SPEC §7 rule 5. */
export const MIN_SCORE = 90;
const REQUEST_TIMEOUT_MS = 10_000;

// The parts of a MusicBrainz recording search response that matching reads.
export interface MbArtistCredit {
  name: string;
  joinphrase?: string;
  artist?: { id?: string; name?: string; 'sort-name'?: string; aliases?: { name: string }[] };
}
export interface MbRelease {
  id: string;
  title: string;
  status?: string;
  date?: string;
  'release-group'?: { 'primary-type'?: string; 'secondary-types'?: string[] };
}
export interface MbRecording {
  id: string;
  score: number;
  title: string;
  'artist-credit'?: MbArtistCredit[];
  releases?: MbRelease[];
}

/** A failure worth retrying: HTTP 503 (or another 5xx), a network error or a timeout. */
export interface Unavailable {
  kind: 'unavailable';
  /** From `Retry-After`, when the server sent one. */
  retryAfterMs?: number;
}

export type SearchOutcome = { kind: 'ok'; recordings: MbRecording[] } | Unavailable;
export type CoverOutcome = { kind: 'found'; url: string } | { kind: 'missing' } | Unavailable;

export interface CatalogMatch {
  title: string;
  artist: string;
  album: string | null;
  recordingId: string;
  releaseId: string | null;
}

/** Escapes Lucene query syntax for a quoted phrase. */
function phrase(text: string): string {
  return `"${text.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}

function retryAfter(res: Response): Unavailable {
  const header = res.headers.get('retry-after');
  const seconds = header !== null ? Number(header) : NaN;
  return Number.isFinite(seconds) && seconds >= 0
    ? { kind: 'unavailable', retryAfterMs: seconds * 1000 }
    : { kind: 'unavailable' };
}

export class MusicBrainzClient {
  private readonly fetch: FetchLike;

  constructor(
    private readonly userAgent: string,
    fetchImpl?: FetchLike,
  ) {
    this.fetch = fetchImpl ?? ((url, init) => fetch(url, init));
  }

  private headers(): Record<string, string> {
    return { 'User-Agent': this.userAgent, Accept: 'application/json' };
  }

  /** The search URL for an artist and title. Suffixes are stripped; case and accents are kept. */
  static searchUrl(artist: string, title: string): string {
    // The first artist only: a list such as "A, B, C" is not a phrase MusicBrainz indexes.
    const query = `recording:${phrase(stripSuffixes(title))} AND artist:${phrase(firstArtist(artist))}`;
    const params = new URLSearchParams({ query, fmt: 'json', limit: '5' });
    return `${MB_SEARCH_URL}?${params.toString()}`;
  }

  /** One recording search. A 4xx other than 429 is not retried: it answers "no result". */
  async searchRecording(artist: string, title: string): Promise<SearchOutcome> {
    let res: Response;
    try {
      res = await this.fetch(MusicBrainzClient.searchUrl(artist, title), {
        method: 'GET',
        headers: this.headers(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { kind: 'unavailable' };
    }
    if (res.status === 503 || res.status === 429 || res.status >= 500) return retryAfter(res);
    if (!res.ok) return { kind: 'ok', recordings: [] };
    try {
      const body = (await res.json()) as { recordings?: MbRecording[] };
      return { kind: 'ok', recordings: Array.isArray(body.recordings) ? body.recordings : [] };
    } catch {
      return { kind: 'unavailable' };
    }
  }

  /** The 250 px front cover URL of a release. */
  static coverUrl(releaseId: string): string {
    return `${COVER_ART_URL}/${encodeURIComponent(releaseId)}/front-250`;
  }

  /**
   * `HEAD` on the Cover Art Archive (SPEC §7 rule 6). The archive answers a present cover with a
   * redirect to the image host; the redirect is not followed, so this is exactly one request.
   */
  async coverArt(releaseId: string): Promise<CoverOutcome> {
    const url = MusicBrainzClient.coverUrl(releaseId);
    let res: Response;
    try {
      res = await this.fetch(url, {
        method: 'HEAD',
        headers: { 'User-Agent': this.userAgent },
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { kind: 'unavailable' };
    }
    if (res.status === 503 || res.status === 429 || res.status >= 500) return retryAfter(res);
    if (res.status >= 200 && res.status < 400) return { kind: 'found', url };
    return { kind: 'missing' };
  }
}

/** The credited artist as MusicBrainz displays it: names joined by their join phrases. */
export function creditedArtist(credits: MbArtistCredit[]): string {
  return credits
    .map((c, i) => c.name + (i < credits.length - 1 ? (c.joinphrase ?? '') : ''))
    .join('');
}

/**
 * Normalised artist names a recording answers to: the full credit, the first credited artist,
 * and that artist's canonical name and aliases (so "Kenshi Yonezu" can match "米津玄師").
 */
function artistNames(rec: MbRecording): Set<string> {
  const credits = rec['artist-credit'] ?? [];
  const names = new Set<string>();
  if (credits.length === 0) return names;
  names.add(normArtist(creditedArtist(credits)));
  const first = credits[0]!;
  names.add(normArtist(first.name));
  if (first.artist?.name) names.add(normArtist(first.artist.name));
  for (const a of first.artist?.aliases ?? []) names.add(normArtist(a.name));
  names.delete('');
  return names;
}

/** Prefers an official album release, then any official release, then the first listed. */
function pickRelease(releases: MbRelease[]): MbRelease | null {
  const official = releases.filter((r) => (r.status ?? 'Official') === 'Official');
  const album = official.find(
    (r) =>
      r['release-group']?.['primary-type'] === 'Album' &&
      (r['release-group']['secondary-types'] ?? []).length === 0,
  );
  return album ?? official[0] ?? releases[0] ?? null;
}

/**
 * Normalised names the request's artist field stands for: the whole field, and its first artist
 * when players list several ("Daft Punk, Pharrell Williams, Nile Rodgers").
 */
function requestArtistNames(artist: string): string[] {
  return [normArtist(artist), normArtist(firstArtist(artist))].filter((n) => n !== '');
}

/** The first artist of a field listing several, without featured artists. */
export function firstArtist(artist: string): string {
  const stripped = stripSuffixes(artist);
  return stripped.split(/\s*[,;]\s*|\s+&\s+/u)[0]?.trim() || stripped;
}

/**
 * SPEC §7 rule 5: accept the top result when its score is 90 or more and its normalised artist
 * equals the request's. Returns the catalogue text to store, or null.
 */
export function pickMatch(recordings: MbRecording[], requestArtist: string): CatalogMatch | null {
  const top = recordings[0];
  if (!top || top.score < MIN_SCORE) return null;
  const names = artistNames(top);
  if (!requestArtistNames(requestArtist).some((n) => names.has(n))) return null;
  const release = pickRelease(top.releases ?? []);
  return {
    title: top.title,
    artist: creditedArtist(top['artist-credit'] ?? []),
    album: release?.title ?? null,
    recordingId: top.id,
    releaseId: release?.id ?? null,
  };
}
