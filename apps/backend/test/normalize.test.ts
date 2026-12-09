import { describe, expect, it } from 'vitest';
import { normArtist, normKey, stripSuffixes } from '../src/services/normalize.ts';

type Pair = [artist: string, title: string];

/**
 * SPEC §12 M5: real title and artist variants as music players report them, each with the plain
 * form it must share a norm_key with (SPEC §7 rule 1).
 */
const SAME_KEY: [label: string, variant: Pair, plain: Pair][] = [
  // Featured artists
  [
    'feat. in brackets',
    ['Daft Punk', 'Get Lucky (feat. Pharrell Williams & Nile Rodgers)'],
    ['Daft Punk', 'Get Lucky'],
  ],
  [
    'feat. in the artist field',
    ['Daft Punk feat. Pharrell Williams', 'Get Lucky'],
    ['Daft Punk', 'Get Lucky'],
  ],
  [
    'Feat. capitalised',
    ['Gotye', 'Somebody That I Used To Know (Feat. Kimbra)'],
    ['Gotye', 'Somebody That I Used to Know'],
  ],
  [
    'feat. in square brackets',
    ['Calvin Harris', 'This Is What You Came For [feat. Rihanna]'],
    ['Calvin Harris', 'This Is What You Came For'],
  ],
  [
    'ft. without brackets',
    ['Eminem', 'Love The Way You Lie ft. Rihanna'],
    ['Eminem', 'Love the Way You Lie'],
  ],
  [
    '(with X), Spotify style',
    ['The Kid LAROI', 'STAY (with Justin Bieber)'],
    ['The Kid LAROI', 'Stay'],
  ],
  [
    'featuring in the artist field',
    ['Drake featuring Rihanna', 'Take Care'],
    ['Drake', 'Take Care'],
  ],
  [
    'ft. in the artist field',
    ['Rihanna ft. Calvin Harris', 'We Found Love'],
    ['Rihanna', 'We Found Love'],
  ],
  [
    '(feat. X) in the artist field',
    ['Mark Ronson (feat. Bruno Mars)', 'Uptown Funk'],
    ['Mark Ronson', 'Uptown Funk'],
  ],
  [
    'feat. and an apostrophe',
    ['Shakira', "Hips Don't Lie (feat. Wyclef Jean)"],
    ['Shakira', 'Hips Dont Lie'],
  ],
  // Remasters
  [
    '- Remastered 2011',
    ['Queen', 'Bohemian Rhapsody - Remastered 2011'],
    ['Queen', 'Bohemian Rhapsody'],
  ],
  [
    '- Remastered 2009',
    ['The Beatles', 'Here Comes The Sun - Remastered 2009'],
    ['The Beatles', 'Here Comes the Sun'],
  ],
  ['- 2017 Remaster', ['David Bowie', '"Heroes" - 2017 Remaster'], ['David Bowie', 'Heroes']],
  ['(2004 Remaster)', ['Fleetwood Mac', 'Dreams (2004 Remaster)'], ['Fleetwood Mac', 'Dreams']],
  [
    '[Remastered]',
    ['Pink Floyd', 'Wish You Were Here [Remastered]'],
    ['Pink Floyd', 'Wish You Were Here'],
  ],
  [
    '- Remaster',
    ['Led Zeppelin', 'Stairway to Heaven - Remaster'],
    ['Led Zeppelin', 'Stairway To Heaven'],
  ],
  [
    '- Mono Version, comma in title',
    ['The Rolling Stones', 'Paint It, Black - Mono Version'],
    ['The Rolling Stones', 'Paint It Black'],
  ],
  [
    'remaster after a kept bracket',
    ['Kate Bush', 'Running Up That Hill (A Deal With God) - 2018 Remaster'],
    ['Kate Bush', 'Running Up That Hill (A Deal with God)'],
  ],
  ['- 2015 Remastered Version', ['Toto', 'Africa - 2015 Remastered Version'], ['Toto', 'Africa']],
  // Live versions
  ['(Live)', ['Nirvana', 'Lake of Fire (Live)'], ['Nirvana', 'Lake Of Fire']],
  [
    '- Live On MTV, 1994',
    ['Eagles', 'Hotel California - Live On MTV, 1994'],
    ['Eagles', 'Hotel California'],
  ],
  [
    '(Live at the Royal Albert Hall)',
    ['Adele', 'Someone Like You (Live at the Royal Albert Hall)'],
    ['Adele', 'Someone Like You'],
  ],
  [
    '- Live at Rock in Rio',
    ['Queen', 'Love of My Life - Live at Rock in Rio, 1985'],
    ['Queen', 'Love Of My Life'],
  ],
  [
    '[Live] after (Remastered)',
    ['Bob Marley & The Wailers', 'No Woman, No Cry (Remastered) [Live]'],
    ['Bob Marley & The Wailers', 'No Woman No Cry'],
  ],
  // Radio edits and single versions
  [
    '- Radio Edit',
    ['The Weeknd', 'Blinding Lights - Radio Edit'],
    ['The Weeknd', 'Blinding Lights'],
  ],
  ['- Radio Edit, short title', ['Avicii', 'Levels - Radio Edit'], ['Avicii', 'Levels']],
  ['(Radio Edit)', ['Robin S', 'Show Me Love (Radio Edit)'], ['Robin S', 'Show Me Love']],
  ['- Single Version', ['Oasis', 'Wonderwall - Single Version'], ['Oasis', 'Wonderwall']],
  [
    '(with X) - Radio Edit',
    ['Ed Sheeran', 'Perfect Duet (with Beyoncé) - Radio Edit'],
    ['Ed Sheeran', 'Perfect Duet'],
  ],
  ['- Edit', ['Fatboy Slim', 'Praise You - Edit'], ['Fatboy Slim', 'Praise You']],
  // Accents, case, typography
  ['accent in artist, case in title', ['Beyoncé', 'Halo'], ['Beyonce', 'HALO']],
  ['Icelandic accents', ['Sigur Rós', 'Hoppípolla'], ['Sigur Ros', 'Hoppipolla']],
  ['French accent', ['Céline Dion', 'My Heart Will Go On'], ['Celine Dion', 'My Heart Will Go On']],
  ['umlauts', ['Mötley Crüe', 'Kickstart My Heart'], ['Motley Crue', 'Kickstart my heart']],
  ['Spanish accents and capitals', ['ROSALÍA', 'DESPECHÁ'], ['Rosalia', 'Despecha']],
  ['decomposed accents (NFD input)', ['Beyoncé', 'Crazy In Love'], ['Beyoncé', 'Crazy in Love']],
  [
    'typographic apostrophes',
    ['Guns N’ Roses', 'Sweet Child O’ Mine'],
    ["Guns N' Roses", "Sweet Child O' Mine"],
  ],
  ['full-width letters (NFKC)', ['ＡＤＯ', 'うっせぇわ'], ['Ado', 'うっせぇわ']],
  ['punctuation and runs of spaces', ['AC/DC', 'Highway  to   Hell'], ['AC-DC', 'Highway to Hell']],
  [
    'plus sign and article case',
    ['Florence + The Machine', 'Dog Days Are Over'],
    ['Florence + the Machine', 'Dog Days Are Over'],
  ],
  // Non-Latin scripts keep their text and still lose suffixes
  [
    'Japanese with a feat. suffix',
    ['YOASOBI', '夜に駆ける (feat. Ayase)'],
    ['YOASOBI', '夜に駆ける'],
  ],
  ['Korean with a remaster suffix', ['BTS', '봄날 - Remastered'], ['BTS', '봄날']],
  ['Cyrillic, live', ['Кино', 'Группа крови (Live)'], ['КИНО', 'Группа Крови']],
  ['Arabic, radio edit', ['عمرو دياب', 'تملي معاك - Radio Edit'], ['عمرو دياب', 'تملي معاك']],
];

/** Keys spelled out: non-Latin text survives intact (no accent folding outside Latin). */
const EXACT_KEY: [label: string, input: Pair, key: string][] = [
  ['Japanese kanji', ['米津玄師', 'Lemon'], '米津玄師\tlemon'],
  ['Japanese kana with dakuten', ['あいみょん', 'マリーゴールド'], 'あいみょん\tマリーゴールド'],
  ['Korean Hangul is not decomposed', ['아이유', '좋은 날'], '아이유\t좋은 날'],
  ['Cyrillic й is kept', ['Би-2', 'Мой рок-н-ролл'], 'би 2\tмой рок н ролл'],
  ['Devanagari vowel signs are kept', ['Arijit Singh', 'तुम ही हो'], 'arijit singh\tतुम ही हो'],
  ['Greek accents are kept', ['Μίκης Θεοδωράκης', 'Ζορμπάς'], 'μίκης θεοδωράκης\tζορμπάς'],
  ['Arabic', ['فيروز', 'كيفك إنت'], 'فيروز\tكيفك إنت'],
  [
    'a bracketed prefix is kept',
    ['The Rolling Stones', "(I Can't Get No) Satisfaction"],
    'the rolling stones\ti cant get no satisfaction',
  ],
  ['a title that is only a suffix is kept', ['Someone', '(Live)'], 'someone\tlive'],
];

/** Variants that name a different recording keep a different key. */
const DIFFERENT_KEY: [label: string, a: Pair, b: Pair][] = [
  ['remix', ['Massive Attack', 'Teardrop (Mad Professor Remix)'], ['Massive Attack', 'Teardrop']],
  [
    "Taylor's Version",
    ['Taylor Swift', "All Too Well (Taylor's Version)"],
    ['Taylor Swift', 'All Too Well'],
  ],
  ['acoustic', ['Eric Clapton', 'Layla - Acoustic'], ['Eric Clapton', 'Layla']],
  [
    'a dash that is part of the title',
    ['Post Malone', 'Sunflower - Spider-Man: Into the Spider-Verse'],
    ['Post Malone', 'Sunflower'],
  ],
  ['different artist, same title', ['Newton Faulkner', 'Teardrop'], ['Massive Attack', 'Teardrop']],
];

describe('normKey (SPEC §7 rule 1)', () => {
  it('has at least 40 real variants in the table', () => {
    expect(SAME_KEY.length + EXACT_KEY.length).toBeGreaterThanOrEqual(40);
  });

  it.each(SAME_KEY)('%s', (_label, variant, plain) => {
    expect(normKey(...variant)).toBe(normKey(...plain));
  });

  it.each(EXACT_KEY)('%s', (_label, input, key) => {
    expect(normKey(...input)).toBe(key);
  });

  it.each(DIFFERENT_KEY)('keeps apart: %s', (_label, a, b) => {
    expect(normKey(...a)).not.toBe(normKey(...b));
  });

  it('is idempotent on its parts and never empty for non-empty input', () => {
    for (const [, [artist, title]] of SAME_KEY) {
      const [a, t] = normKey(artist, title).split('\t');
      expect(a).not.toBe('');
      expect(t).not.toBe('');
      expect(normKey(a!, t!)).toBe(normKey(artist, title));
    }
  });
});

describe('stripSuffixes and normArtist', () => {
  it('keeps case and accents for the search query', () => {
    expect(stripSuffixes('Hoppípolla - Remastered 2011')).toBe('Hoppípolla');
    expect(stripSuffixes('Get Lucky (feat. Pharrell Williams)')).toBe('Get Lucky');
  });
  it('drops featured artists from the artist', () => {
    expect(normArtist('Daft Punk feat. Pharrell Williams')).toBe('daft punk');
    expect(normArtist('Beyoncé')).toBe('beyonce');
  });
});
