// Text of the Diagnostics screen (debug builds only, SPEC §9). This folder is kept out of release
// bundles by metro.config.js, so its text lives here rather than in src/ui/strings.ts:
// scripts/check-bundle.mjs looks for some of these strings to prove a release bundle is clean.
export const diagnosticsStrings = {
  title: 'Diagnostics',
  radio: 'Radio module',
  nowPlaying: 'Now-playing module',
  unavailable: 'unavailable',
  register: 'Register this device',
  registered: 'Registered',
  notRegistered: 'Not registered',
  start: 'Start sharing (3 h)',
  stop: 'Stop sharing',
  publish: 'Publish test track',
  unpublish: 'Clear test track',
  inject: 'Inject simulated sighting',
  tick: 'Run tick now',
  reset: 'Reset device (new tokens)',
  catches: 'Resolved catches',
  noCatches: 'None yet',
  permissionDenied: 'Nearby devices permission denied',
  forceQuit: 'Sharing stopped because Earshot was closed from the app switcher.',
  testTrackTitle: 'Earshot test track',
  testTrackArtist: (platform: string) => `Diagnostics (${platform})`,
} as const;
