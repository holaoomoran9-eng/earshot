// Earshot design tokens for React Native. Generated from tokens.json: keep the two in step.
// Copied from docs/design/theme.ts (M4). Keep the two in step.

export const colors = {
  ink: '#0D0E11',
  panel: '#16181D',
  band: '#121318',
  line: '#2A2D35',
  lineStrong: '#4A4E59',
  tickOff: '#33363F',
  fillQuiet: '#3A3E48',
  ringQuiet: '#22252C',
  text: '#F2F3EE',
  textMuted: '#A3A7B0',
  signal: '#FF4B2B',
  signalHalo: '#24110D',
  echo: '#D5FF40',
  onEcho: '#0D0E11',
  onSignal: '#0D0E11',
  tapeShell: '#C9CBC3',
  tapeShellDark: '#AFB1A9',
  tapeScrew: '#8B8E86',
  tapeLabel: '#F2F3EE',
} as const;

// Font family names depend on how the fonts are loaded (expo-font). Map them here once.
export const fonts = {
  display400: 'BricolageGrotesque_400Regular',
  display600: 'BricolageGrotesque_600SemiBold',
  display700: 'BricolageGrotesque_700Bold',
  display800: 'BricolageGrotesque_800ExtraBold',
  mono400: 'DMMono_400Regular',
  mono500: 'DMMono_500Medium',
} as const;

// letterSpacing is in points: em value multiplied by the font size.
export const type = {
  keyFigure: { fontFamily: fonts.display800, fontSize: 132, lineHeight: 132, letterSpacing: -5.3 },
  hero: { fontFamily: fonts.display800, fontSize: 52, lineHeight: 50, letterSpacing: -1 },
  onboardingTitle: {
    fontFamily: fonts.display800,
    fontSize: 40,
    lineHeight: 41,
    letterSpacing: -0.8,
  },
  title: { fontFamily: fonts.display700, fontSize: 28, lineHeight: 31, letterSpacing: -0.3 },
  subtitle: { fontFamily: fonts.display700, fontSize: 22, lineHeight: 26 },
  bodyLarge: { fontFamily: fonts.display400, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.display400, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.display600, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: fonts.display400, fontSize: 13, lineHeight: 18 },
  button: { fontFamily: fonts.display700, fontSize: 16, lineHeight: 20 },
  monoFigure: { fontFamily: fonts.mono400, fontSize: 20, lineHeight: 22 },
  monoLabel: {
    fontFamily: fonts.mono400,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  monoSmall: {
    fontFamily: fonts.mono400,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
} as const;

export const radius = {
  chip: 4,
  coverSmall: 6,
  cover: 10,
  button: 14,
  card: 16,
  pill: 22,
  round: 9999,
} as const;

export const space = {
  screen: 20,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 28,
} as const;

export const size = {
  touchTarget: 44,
  buttonHeight: 52,
  buttonHeightLarge: 56,
  echoButtonHeight: 56,
  tabBarHeight: 64,
  pillHeight: 44,
  goOnAirButton: 128,
  heroCover: 216,
  dialHeight: 100,
  iconStroke: 1.8,
  icon: 22,
  iconSmall: 20,
} as const;

export const dial = {
  minutesShown: 120,
  minorTickEveryMin: 2,
  midTickEveryMin: 10,
  majorTickEveryMin: 30,
  tickHeights: { minor: 8, mid: 14, major: 22 },
  tickWidths: { minor: 1, mid: 1, major: 2 },
  markerSize: 24,
  needleWidth: 2,
} as const;

// The five reactions of the spec (section 7) and their names in the interface.
export const echoKinds = [
  { kind: 'love', label: 'Love' },
  { kind: 'fire', label: 'Fire' },
  { kind: 'same', label: 'Same' },
  { kind: 'new', label: 'New' },
  { kind: 'wave', label: 'Hi' },
] as const;

export type EchoKind = (typeof echoKinds)[number]['kind'];

// Cassette on Today's tape (DESIGN.md `Cassette`, exact values from screens/tape.html), drawn at
// this size and scaled to the screen width.
export const cassette = {
  width: 350,
  height: 214,
  radius: 14,
  label: { inset: 14, height: 92, radius: 6, stripe: 10, padX: 14, lineTop: 10, titleTop: 8 },
  labelLine: { fontFamily: fonts.mono400, fontSize: 11, lineHeight: 14, letterSpacing: 1.1 },
  labelTitle: { fontFamily: fonts.display800, fontSize: 20, lineHeight: 22, letterSpacing: -0.2 },
  window: { left: 65, top: 118, width: 220, height: 60 },
  reel: { size: 40, inset: 10, thin: 6, thick: 12 },
  slot: { inset: 58, top: 22, height: 16, radius: 3 },
  screw: { size: 8, inset: 18, bottom: 12 },
  lip: { inset: 110, height: 22, radius: 8 },
} as const;

/** Tape rows: index and time in 12 pt mono (screens/tape.html). */
export const tapeRow = {
  height: 44,
  indexWidth: 30,
  mono: { fontFamily: fonts.mono400, fontSize: 12, lineHeight: 15 },
} as const;
