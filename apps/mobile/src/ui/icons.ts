// Earshot icons as drawing data for react-native-svg.
// All icons: viewBox "0 0 24 24", fill "none", stroke currentColor, strokeWidth 1.8,
// strokeLinecap "round", strokeLinejoin "round". Copied from docs/design/icons.ts (M4).

export type IconShape =
  | { type: 'path'; d: string }
  | { type: 'circle'; cx: number; cy: number; r: number }
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx: number };

export const icons: Record<string, IconShape[]> = {
  // Echo kinds (reactions)
  love: [
    { type: 'path', d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
  ],
  fire: [
    {
      type: 'path',
      d: 'M12 21c-3.3 0-6-2.5-6-5.8 0-2.6 1.7-4 2.8-5.7.9-1.4 1.2-2.9 1-4.5 2.6 1.2 4.2 3.6 4.4 6 .7-.5 1.2-1.3 1.4-2.2 1.5 1.6 2.4 3.6 2.4 5.9 0 3.5-2.7 6.3-6 6.3z',
    },
  ],
  same: [
    { type: 'path', d: 'M9 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm6 0a5 5 0 1 0 0 10 5 5 0 0 0 0-10z' },
  ],
  new: [{ type: 'path', d: 'M12 3v6m0 6v6M3 12h6m6 0h6M6.5 6.5l3 3m5 5 3 3m0-11-3 3m-5 5-3 3' }],
  wave: [{ type: 'path', d: 'M2 12c1.7-5 3.3-5 5 0s3.3 5 5 0 3.3-5 5 0 3.3 5 5 0' }],

  // Tab bar
  tabDial: [{ type: 'path', d: 'M4 9v6M8 6v12M12 3v18M16 6v12M20 9v6' }],
  tabEchoes: [
    { type: 'circle', cx: 12, cy: 12, r: 2 },
    {
      type: 'path',
      d: 'M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15',
    },
  ],
  tabTape: [
    { type: 'rect', x: 3, y: 6, width: 18, height: 12, rx: 2 },
    { type: 'circle', cx: 9, cy: 12, r: 1.8 },
    { type: 'circle', cx: 15, cy: 12, r: 1.8 },
  ],

  // Actions and information
  settings: [
    { type: 'path', d: 'M4 7h10M18 7h2M4 17h2M10 17h10' },
    { type: 'circle', cx: 16, cy: 7, r: 2 },
    { type: 'circle', cx: 8, cy: 17, r: 2 },
  ],
  close: [{ type: 'path', d: 'M6 6l12 12M18 6L6 18' }],
  trash: [{ type: 'path', d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13' }],
  music: [
    { type: 'path', d: 'M9 18V6l10-2v12' },
    { type: 'circle', cx: 6.5, cy: 18, r: 2.5 },
    { type: 'circle', cx: 16.5, cy: 16, r: 2.5 },
  ],
  rotate: [
    { type: 'path', d: 'M20 12a8 8 0 1 1-2.6-5.9' },
    { type: 'path', d: 'M20 4v4h-4' },
  ],
  info: [
    { type: 'circle', cx: 12, cy: 12, r: 9 },
    { type: 'path', d: 'M12 8v5M12 16.5v.5' },
  ],
};
