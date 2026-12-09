import { normKey, type Track } from '@earshot/protocol';

/**
 * Same track by the backend's norm_key rules (SPEC §7), so the catalogue text of a catch matches
 * the player text this phone published ("Song - Remastered 2011" and "Song").
 */
export function sameTrack(
  a: { title: string; artist: string },
  b: { title: string; artist: string },
): boolean {
  return normKey(a.artist, a.title) === normKey(b.artist, b.title);
}

/**
 * The In sync rule (design, confirmed by the owner 2026-12-09): a catch that resolves to the same
 * catalogue track the user is publishing right now. Computed on the phone, nothing is sent.
 * At most once per track per session: `shown` holds the keys already shown.
 */
export function inSyncKey(
  caught: Track,
  published: { title: string; artist: string } | null,
  shown: readonly string[],
): string | null {
  if (!published || !sameTrack(caught, published)) return null;
  const key = normKey(caught.artist, caught.title);
  return shown.includes(key) ? null : key;
}
