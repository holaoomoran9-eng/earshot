/**
 * Normalised key for a track (SPEC §7). M1 keeps it basic: lowercase, NFKC, punctuation and
 * spaces collapsed. M5 adds the suffix rules ("(feat. X)", "- Remastered 2011", ...).
 */
export function normKey(artist: string, title: string): string {
  const norm = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\p{P}\p{S}\s]+/gu, ' ')
      .trim();
  return `${norm(artist)}\t${norm(title)}`; // tabs cannot survive norm()
}
