/**
 * Every user-facing string lives here (SPEC §9 quality bar). English first. Wording on designed
 * screens is copied from docs/design; screens the design does not cover use plain wording.
 */
const WORDS = [
  'None',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];
const word = (n: number) => WORDS[n] ?? String(n);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const strings = {
  appName: 'Vice Versa',
  sharing: {
    notificationTitle: 'Vice Versa is sharing',
    notificationStop: 'Stop',
    channelName: 'Sharing status',
    notificationWaiting: 'Waiting for music',
    notificationSharing: (title: string) => `Sharing: ${title}`,
    notificationPause: 'Pause',
    notificationResume: 'Resume',
    notificationPaused: 'Paused. Nothing is sent or received.',
    sessionEndedTitle: 'Vice Versa is off air',
    sessionEndedBody: 'Your sharing session ended. Nothing is sent or received now.',
  },
  tabs: {
    dial: 'DIAL',
    dialA11y: 'Dial',
    echoes: 'ECHOES',
    echoesA11y: 'Echoes',
    tape: 'TAPE',
    tapeA11y: 'Tape',
  },
  air: {
    on: 'ON AIR',
    onA11y: 'On air. Tap to stop sharing now.',
    off: 'OFF AIR',
    offA11y: 'Off air',
    paused: 'PAUSED',
    pausedA11y: 'Paused. Tap to resume sharing.',
    pause: 'PAUSE',
    pauseA11y: 'Pause sharing',
    timeLeft: (h: number, m: number) =>
      h > 0 ? `${h} h ${String(m).padStart(2, '0')} left` : `${m} min left`,
    noLimit: 'NO LIMIT',
    settings: 'Settings',
  },
  dial: {
    broadcasting: 'YOU ARE BROADCASTING',
    reached: 'reached',
    reachedA11y: (n: number) => `${n} ${plural(n, 'person', 'people')} reached today`,
    waiting: 'Waiting for music',
    aboutToShare: 'About to go out',
    playerPaused: 'Paused. Sharing stops in a minute.',
    notShared: 'This track is not shared',
    notSharedReason: (reason: string) =>
      ({
        not_in_catalogue: 'It is not in the music catalogue, so nearby phones would see nothing.',
        catalogue_busy: 'The catalogue is busy. It will try again in a moment.',
      })[reason] ?? `Reason: ${reason}`,
    iphoneAppleMusic: 'On iPhone, Vice Versa works with Apple Music.',
    sessionPaused: 'Sharing is paused. Nothing is sent or received.',
    caughtAt: (time: string, ago: string) => `CAUGHT AT ${time} · ${ago}`,
    ago: (minutes: number) =>
      minutes < 1
        ? 'JUST NOW'
        : minutes < 60
          ? `${minutes} MIN AGO`
          : `${Math.floor(minutes / 60)} H AGO`,
    noCatchTitle: 'Nothing caught yet',
    noCatchBody: 'Tracks from people nearby who share too will land here.',
    marker: (title: string, artist: string, time: string) =>
      `${title} by ${artist}, caught at ${time}`,
    sendAnEcho: 'SEND AN ECHO',
    echoHint: 'ONE TAP, NO WORDS',
    echoSent: 'ECHO SENT',
    echoA11y: (label: string, sent: boolean) => (sent ? `${label}, sent` : `Send ${label}`),
    openIn: 'Open in my music app',
    offSignal: 'NO SIGNAL IN, NO SIGNAL OUT',
  },
  silence: {
    title: 'Radio\nsilence.',
    titleA11y: 'Radio silence.',
    body: "Nothing leaves this phone and nothing comes in. Today's catches are still on your tape.",
    goFor: 'GO ON AIR FOR',
    duration: (h: number | null) => (h === null ? 'No limit' : `${h} h`),
    durationA11y: (h: number | null) =>
      h === null ? 'No limit' : `${h} ${plural(h, 'hour', 'hours')}`,
    goOnAir: ['GO', 'ON AIR'] as const,
    goOnAirA11y: 'Go on air',
    stopsAfter: (h: number | null) =>
      h === null
        ? 'Stays on until you stop it.'
        : `Stops by itself after ${h} ${plural(h, 'hour', 'hours')}.`,
    cutAnyMoment: 'You can cut the signal at any moment. One tap, no confirmation.',
    fact1: 'People nearby see your song. Never your name, your phone or where you are.',
    fact2: 'Your anonymous code changes every 15 minutes.',
  },
  notices: {
    forceQuit: 'Sharing stopped because Vice Versa was closed from the app switcher.',
    stoppedExpired: 'Sharing stopped: the timer ended.',
    stoppedNative: 'Sharing was stopped from the notification.',
    stoppedMusicAccess: 'Sharing stopped because music access was turned off.',
    bluetoothOff: 'Bluetooth is off. Turn it on to share and to catch songs nearby.',
    permissionDenied: 'Vice Versa needs the Nearby devices permission to share.',
    permissionDeniedIos: 'Vice Versa needs Bluetooth access to share. Turn it on in Settings.',
    musicAccessAndroid: 'Vice Versa needs notification access to read the song you are playing.',
    musicAccessIos: 'Vice Versa needs Apple Music access to read the song you are playing.',
    cannotBroadcast:
      'This phone cannot broadcast over Bluetooth. You can still catch songs from people nearby.',
    offline: (n: number) =>
      n > 0
        ? `Offline. ${n} ${plural(n, 'catch is', 'catches are')} waiting and will appear when you reconnect.`
        : 'Offline. Catches will appear when you reconnect.',
    openSettings: 'Open Settings',
    allowAccess: 'Allow access',
    tryAgain: 'Try again',
  },
  tape: {
    header: "TODAY'S TAPE",
    headerA11y: "Today's tape",
    erase: "Erase today's tape",
    eraseConfirm:
      'This deletes every song you caught today from this phone. Echoes you sent stay sent.',
    eraseCancel: 'Cancel',
    eraseYes: 'Erase',
    label: (date: string, side: string, minutes: number) =>
      `${date} · SIDE ${side} · ${minutes} MIN`,
    labelA11y: (side: string, minutes: number) => `Side ${side}, ${minutes} minutes`,
    songs: (n: number) =>
      `${n} ${plural(n, 'song', 'songs')} from ${n} ${plural(n, 'stranger', 'strangers')}`,
    blank: 'Blank tape',
    title: 'The street made you a mixtape.',
    body: 'Every song you caught today, in the order you crossed it. It lives on this phone only.',
    emptyBody:
      'Go on air and every song you catch today lands here, in the order you cross it. It lives on this phone only.',
    rowA11y: (index: string, title: string, artist: string, time: string) =>
      `${index}: ${title} by ${artist}, caught at ${time}`,
    more: (side: string, n: number) => `+ ${n} more on side ${side}`,
    sideBAtNoon: 'side B starts at noon',
    showAll: 'Show the whole tape',
    share: 'Share the tape cover',
    shareTitle: "Today's tape",
    shareFailed: 'The tape cover could not be shared. Try again.',
  },
  echoes: {
    header: 'ECHOES',
    headerA11y: 'Echoes',
    caught: (n: number) =>
      n === 1 ? 'person caught your music today' : 'people caught your music today',
    nobody: 'Nobody caught your music yet today',
    side: (sent: number) => `None of them knows who you are. ${word(sent)} sent something back.`,
    sideNone: 'None of them knows who you are.',
    thisWeek: 'THIS WEEK',
    weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const,
    weekdayNames: [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ] as const,
    dayA11y: (day: string, n: number | null) =>
      n === null ? `${day}: still to come` : `${day}: ${n} reached`,
    cameBack: 'ECHOES THAT CAME BACK',
    row: {
      love: 'Someone nearby sent Love',
      fire: 'Someone nearby sent Fire',
      same: 'Someone was playing it too',
      new: 'New to someone nearby',
      wave: 'Someone nearby said Hi',
    },
    none: 'No echoes yet. They show up here when someone nearby reacts to your song.',
    off: 'Echoes are switched off in Settings. Nothing is shown or notified.',
    notifyTitle: 'Vice Versa',
    notifyOne: (title: string) => `Someone nearby reacted to ${title}`,
    notifyMany: (n: number) => `${n} echoes came back to your music`,
    channelName: 'Echoes',
  },
  echoKinds: { love: 'Love', fire: 'Fire', same: 'Same', new: 'New', wave: 'Hi' },
  inSync: {
    pill: (time: string) => `IN SYNC · ${time}`,
    you: 'YOU',
    someone: 'SOMEONE',
    title: 'Same song.\nSame street.',
    titleA11y: 'Same song. Same street.',
    body: 'Someone within earshot is playing this too, right now.',
    send: 'Send a Same echo',
    keepWalking: 'Keep walking',
    note: 'They learn that someone nearby echoed.\nNot who. Not where.',
    close: 'Close',
  },
  catchSheet: {
    title: 'This catch',
    openIn: 'OPEN IN',
    apps: {
      spotify: 'Spotify',
      youtubeMusic: 'YouTube Music',
      appleMusic: 'Apple Music',
      deezer: 'Deezer',
    },
    copy: 'Copy title and artist',
    copied: 'Copied',
    more: 'MORE',
    hide: 'Hide from my dial',
    block: 'Block this person',
    blockConfirm:
      'They will not see your songs and you will not see theirs. They are never told. Block?',
    blockYes: 'Block',
    report: 'REPORT',
    reasons: { offensive: 'Offensive', not_music: 'Not music', other: 'Something else' },
    reported: 'Thanks. The report was sent.',
    cancel: 'Cancel',
    close: 'Close',
    failed: 'That did not go through. Check your connection and try again.',
  },
  onboarding: {
    brand: 'earshot',
    step: (n: number) => `${n} / 4`,
    stepA11y: (n: number) => `Step ${n} of 4`,
    welcome: {
      title: ['People near you', 'hear your song.'] as const,
      never: 'Never you.',
      theyGet: 'THEY GET',
      sampleTitle: 'Kite Season',
      sampleArtist: 'Halden',
      sampleCaught: 'CAUGHT 08:42',
      theyNever: 'THEY NEVER GET',
      never1: 'Your name',
      never2: 'Your phone',
      never3: 'Where you are',
      never4: 'How close you were',
      never5: 'Your other songs',
      honest:
        'The honest part: someone standing right next to you may still guess it is you. That is the deal.',
      yes: 'Sounds fair',
      no: 'Not for me',
      footer: 'NO ACCOUNT · NO LOCATION · NO CHAT',
      left: 'Nothing was registered and nothing was sent. You can close Vice Versa.',
      back: 'Back',
    },
    age: {
      title: (age: number) => `Are you ${age} or older?`,
      body: 'Vice Versa is for people old enough to decide what they share with strangers.',
      yes: (age: number) => `Yes, I am ${age} or older`,
      no: 'No',
      tooYoung: (age: number) =>
        `Vice Versa is for people ${age} and over. Nothing was registered.`,
      failed: 'Could not reach Vice Versa. Check your connection and try again.',
    },
    bluetooth: {
      title: 'Bluetooth swaps an anonymous code.',
      body: 'Nearby phones swap a random code that changes every 15 minutes. Vice Versa never uses your location.',
      stops: 'Sharing stops when you turn it off or when the timer ends.',
      rename:
        "A phone that connects can read your phone's Bluetooth name. If it contains your name, rename your phone in its settings.",
      allow: 'Allow Nearby devices',
      iosNext: 'Continue',
      iosNote: 'iPhone asks for Bluetooth the first time you go on air.',
      denied:
        'Without this permission Vice Versa can neither share nor catch songs. You can allow it later in Settings.',
      skip: 'Not now',
    },
    music: {
      title: 'Which song is playing?',
      androidBody:
        'Vice Versa uses notification access for one thing: reading the title and artist of music playing in the apps you choose. It does not read or store your notifications.',
      iosBody:
        'Vice Versa reads the title and artist of the song playing in Apple Music so people nearby can see it while sharing is on.',
      iosLimit: 'On iPhone, Vice Versa works with Apple Music.',
      androidButton: 'Open notification access',
      iosButton: 'Allow Apple Music access',
      granted: 'Music access is on.',
      apps: 'Choose music apps',
      notifications: 'Tell me when someone echoes',
      notificationsOn: 'Echo notifications are on.',
      never: 'Vice Versa never reads your notifications and never uses your location.',
      done: 'Done',
      later: 'Later',
    },
  },
  settings: {
    title: 'Settings',
    musicApps: 'Music apps',
    musicAppsHelp:
      'Vice Versa reads only the apps switched on here. The app name never leaves your phone.',
    allowedApps: 'Music apps Vice Versa may read',
    notInstalled: 'not installed',
    autoOff: 'Go on air for, by default',
    history: 'Keep catches for',
    historyDays: (d: number) => `${d} days`,
    receive: 'Receive echoes',
    receiveHelp: 'When off, echoes are neither shown nor notified.',
    clear: 'Clear history',
    clearConfirm: 'Delete every catch and echo stored on this phone?',
    clearYes: 'Clear',
    delete: 'Delete my data',
    deleteConfirm:
      'This deletes everything Vice Versa holds about this phone, on the server and here, and starts over.',
    deleteYes: 'Delete everything',
    deleteFailed: 'Could not reach Vice Versa, so nothing was deleted. Try again when online.',
    privacy: 'Privacy policy',
    privacyMissing: 'The privacy policy is published before launch.',
    licences: 'Licences',
    diagnostics: 'Diagnostics',
    cancel: 'Cancel',
  },
  licences: {
    title: 'Licences',
    items: [
      ['Bricolage Grotesque', 'SIL Open Font License 1.1'],
      ['DM Mono', 'SIL Open Font License 1.1'],
      ['MusicBrainz data', 'CC0 1.0 (core data)'],
      ['Cover Art Archive images', 'Rights belong to their owners; shown as album covers.'],
      ['React Native, Expo and other libraries', 'MIT and other open-source licences'],
    ] as const,
  },
} as const;
