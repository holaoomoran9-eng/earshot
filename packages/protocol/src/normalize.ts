// Shared by the backend (norm_key, SPEC §7) and the app (In sync rule). Pure: no imports.
/**
 * Track text normalisation (SPEC §7, catalogue modes, rule 1).
 *
 * `normKey` is the catalogue lookup key: lowercase, Unicode NFKC, bracketed and dashed suffixes
 * removed ("(feat. X)", "- Remastered 2011", "- Radio Edit", "(Live)"), punctuation and spaces
 * collapsed. Accents on Latin letters are folded ("Beyoncé" = "Beyonce"); every other script is
 * kept intact, so Japanese, Korean, Cyrillic, Arabic or Devanagari text still has a key.
 */

// A suffix is removed only when it carries one of these words, so a title such as
// "Pt. 2 (Intro)", "Song (Remix)" or "Song (Taylor's Version)" keeps the part that names a
// different recording. Collaboration words count only at the start: "(feat. X)", "(with X)".
const COLLAB = /^\s*(?:feat\.?|ft\.?|featuring|with)\s/iu;
const SUFFIX_WORDS = [
  String.raw`remaster(?:ed)?`,
  'live',
  'radio edit',
  'radio version',
  'single version',
  'album version',
  'original version',
  'single edit',
  'edit',
  'mono',
  'stereo',
  'explicit',
  'clean',
  'deluxe',
  'bonus track',
  String.raw`\d+(?:th|st|nd|rd)? anniversary`,
  'edition',
];
const SUFFIX_WORD = new RegExp(
  `(?:^|[\\s(\\[])(?:${SUFFIX_WORDS.join('|')})(?=$|[\\s.,:;)\\]])`,
  'iu',
);
const isSuffix = (inner: string) => COLLAB.test(inner) || SUFFIX_WORD.test(` ${inner}`);

// "Title (…)" or "Title […]" at the end.
const BRACKETED = /\s*[([]([^()[\]]*)[)\]]\s*$/u;
// "Title - …" at the end (hyphen, en dash or em dash, surrounded by spaces).
const DASHED = /\s+[-–—]\s+([^-–—]+)$/u;
// "Title feat. X" / "Artist ft. X" / "Artist featuring X" without brackets.
const INLINE_FEAT = /\s+(?:feat\.?|ft\.|featuring)\s.*$/iu;

/** Removes the suffixes of rule 1, repeatedly; never returns an empty string for non-empty input. */
export function stripSuffixes(text: string): string {
  let s = text.normalize('NFKC').trim();
  for (;;) {
    const before = s;
    const b = BRACKETED.exec(s);
    if (b && isSuffix(b[1]!)) s = s.slice(0, b.index);
    const d = DASHED.exec(s);
    if (d && isSuffix(d[1]!)) s = s.slice(0, d.index);
    s = s.replace(INLINE_FEAT, '').trim();
    if (s === before) break;
  }
  return s || text.normalize('NFKC').trim();
}

/** Lowercase, NFKC, Latin accents folded, apostrophes dropped, other punctuation and spaces collapsed. */
export function foldText(text: string): string {
  return (
    text
      .normalize('NFKC')
      .toLowerCase()
      // Fold accents on Latin letters only: decomposing Hangul or kana would change the text.
      .normalize('NFD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
      .normalize('NFC')
      .replace(/['‘’`´]/gu, '')
      .replace(/[\p{P}\p{S}\s]+/gu, ' ')
      .trim()
  );
}

/** Normalised artist, as compared with the catalogue's in rule 5. */
export function normArtist(artist: string): string {
  return foldText(stripSuffixes(artist));
}

/** Normalised title. */
export function normTitle(title: string): string {
  return foldText(stripSuffixes(title));
}

/** The `norm_key` of SPEC §8: normalised artist and title. */
export function normKey(artist: string, title: string): string {
  return `${normArtist(artist)}\t${normTitle(title)}`; // a tab cannot survive foldText()
}
