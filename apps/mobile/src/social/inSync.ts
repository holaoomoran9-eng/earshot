import type { Track } from '@earshot/protocol';

const norm = (s: string) => s.normalize('NFKC').toLocaleLowerCase().trim();

export function sameTrack(
  a: { title: string; artist: string },
  b: { title: string; artist: string },
) {
  return norm(a.title) === norm(b.title) && norm(a.artist) === norm(b.artist);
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
  const key = `${norm(caught.title)}\u0000${norm(caught.artist)}`;
  return shown.includes(key) ? null : key;
}
