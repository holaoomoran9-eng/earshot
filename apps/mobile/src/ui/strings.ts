/** Every user-facing string lives here (SPEC §9 quality bar). English first. */
export const strings = {
  appName: 'Earshot',
  home: {
    title: 'Nearby',
    placeholder: 'Nothing here yet.',
    sharingOff: 'Sharing is off',
    sharingOn: (until: string | null) =>
      until ? `Sharing until ${until}` : 'Sharing until you turn it off',
    start: 'Start sharing',
    stop: 'Stop sharing',
    duration: 'Stay on for',
    durationLabel: (hours: number | null) => (hours === null ? 'Until off' : `${hours} h`),
    nowSharing: 'Now sharing',
    waitingForMusic: 'Waiting for music',
    aboutToShare: (title: string) => `About to share ${title}…`,
    paused: (title: string) => `Paused: ${title}. Sharing stops in a minute.`,
    notShared: (reason: string) => `This track is not shared (${reason}).`,
    iphoneAppleMusic: 'On iPhone, Earshot works with Apple Music.',
    stoppedExpired: 'Sharing stopped: the timer ended.',
    stoppedNative: 'Sharing was stopped from the notification.',
    stoppedMusicAccess: 'Sharing stopped because music access was turned off.',
    forceQuit: 'Sharing stopped because Earshot was closed from the app switcher.',
    permissionDenied: 'Earshot needs the Nearby devices permission to share.',
    encounters: 'Heard nearby',
    noEncounters: 'Tracks from people nearby will appear here.',
    settings: 'Settings',
    ago: (minutes: number) =>
      minutes < 1
        ? 'just now'
        : minutes < 60
          ? `${minutes} min ago`
          : `${Math.floor(minutes / 60)} h ago`,
  },
  musicAccess: {
    title: 'Music access',
    androidDisclosure:
      'Earshot uses notification access for one thing: reading the title and artist of music playing in the apps you choose. It does not read or store your notifications.',
    androidButton: 'Open notification access',
    iosExplain:
      'Earshot reads the song playing in Apple Music so people nearby can see it while sharing is on.',
    iosButton: 'Allow Apple Music access',
    denied: 'Music access is off. Turn it on in Settings to share.',
    openSettings: 'Open Settings',
  },
  settings: {
    title: 'Settings',
    allowedApps: 'Music apps Earshot may read',
    allowedAppsHelp:
      'Earshot reads only the apps switched on here. The app name never leaves your phone.',
    notInstalled: 'not installed',
  },
  sharing: {
    notificationTitle: 'Earshot is sharing',
    notificationStop: 'Stop',
    channelName: 'Sharing status',
    notificationWaiting: 'Waiting for music',
    notificationSharing: (title: string) => `Sharing: ${title}`,
  },
  diagnostics: {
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
  },
} as const;
