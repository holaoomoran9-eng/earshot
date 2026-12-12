import type { ConfigContext, ExpoConfig } from 'expo/config';

// Android permissions that must never appear in the merged manifest (SPEC §9, §10 rule 4).
const BLOCKED_PERMISSIONS = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.RECORD_AUDIO',
  'android.permission.READ_CONTACTS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
];

// Development builds talk to a local backend over HTTP on the LAN; release builds use HTTPS only
// (SPEC §9). Set EARSHOT_API_URL to the Mac's LAN address when building for a phone.
//
// Release mode: EARSHOT_RELEASE=1, set by the `preview` and `production` profiles in eas.json and
// by `pnpm run check:release`; set it yourself for a local store build. In release mode the config
// refuses to load unless EARSHOT_API_URL is an https:// URL, and withReleaseBuild removes the
// iPhone App Transport Security exceptions. Android release builds never allow cleartext HTTP.
const release = process.env.EARSHOT_RELEASE === '1';
const apiUrl = process.env.EARSHOT_API_URL ?? (release ? '' : 'http://localhost:8080');
if (release && !/^https:\/\/[^/\s]+/.test(apiUrl)) {
  throw new Error(
    `EARSHOT_RELEASE=1 needs EARSHOT_API_URL to be an https:// URL (got "${apiUrl}"). ` +
      'Release builds allow HTTPS only (SPEC §9).',
  );
}
const devHttp = !release && apiUrl.startsWith('http://');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Vice Versa',
  slug: 'earshot',
  scheme: 'earshot',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    // Placeholder identifier; the owner sets the final one before App Store Connect (HUMAN_TODO).
    bundleIdentifier: process.env.EARSHOT_IOS_BUNDLE_ID ?? 'com.earshot.app',
    // Signing team for local device builds (e.g. a free Personal Team); EAS sets its own.
    ...(process.env.EARSHOT_APPLE_TEAM_ID
      ? { appleTeamId: process.env.EARSHOT_APPLE_TEAM_ID }
      : {}),
    // Brand icons: docs/brand/app. iOS draws its own background for the dark and tinted icons.
    icon: {
      light: './assets/icon.png',
      dark: './assets/ios-dark.png',
      tinted: './assets/ios-tinted.png',
    },
    supportsTablet: false,
    infoPlist: {
      NSBluetoothAlwaysUsageDescription:
        'Vice Versa uses Bluetooth to swap an anonymous code with people nearby.',
      NSAppleMusicUsageDescription:
        'Vice Versa reads the title and artist of the song playing in Apple Music so people nearby can see it while sharing is on.',
      UIBackgroundModes: ['bluetooth-central', 'bluetooth-peripheral'],
      ...(devHttp ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : {}),
    },
  },
  android: {
    package: 'com.earshot.app',
    adaptiveIcon: {
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundColor: '#FF4B2B',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    blockedPermissions: BLOCKED_PERMISSIONS,
  },
  plugins: [
    // Listed first: Expo applies Info.plist mods in reverse order, so these run last.
    ['./plugins/withReleaseBuild', { release }],
    './plugins/withoutBiometrics',
    'expo-router',
    'expo-status-bar',
    [
      // The splash runs straight into the dark app: brand mark on ink (docs/brand/README.md).
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#0D0E11' },
    ],
    'expo-sqlite',
    'expo-secure-store',
    'expo-image',
    [
      'expo-build-properties',
      {
        android: { minSdkVersion: 31, targetSdkVersion: 36 },
      },
    ],
    './plugins/withEarshotAndroidManifest',
  ],
  experiments: { typedRoutes: true },
  extra: {
    // Development builds talk to a local backend on the LAN; release builds use HTTPS (SPEC §9).
    // EAS `preview` and `production` set EARSHOT_API_URL to the Render test backend (eas.json).
    apiUrl,
    // Expo project @holaaomoran/earshot, used by EAS Build.
    eas: { projectId: '75ea936e-4897-4101-8bc4-426a4263b112' },
  },
  owner: 'holaaomoran',
});
