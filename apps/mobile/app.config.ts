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

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Earshot',
  slug: 'earshot',
  scheme: 'earshot',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    // Placeholder identifier; the owner sets the final one before App Store Connect (HUMAN_TODO).
    bundleIdentifier: 'com.earshot.app',
    supportsTablet: false,
    infoPlist: {
      NSBluetoothAlwaysUsageDescription:
        'Earshot uses Bluetooth to swap an anonymous code with people nearby.',
      NSAppleMusicUsageDescription:
        'Earshot reads the title and artist of the song playing in Apple Music so people nearby can see it while sharing is on.',
      UIBackgroundModes: ['bluetooth-central', 'bluetooth-peripheral'],
    },
  },
  android: {
    package: 'com.earshot.app',
    adaptiveIcon: {
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    blockedPermissions: BLOCKED_PERMISSIONS,
  },
  plugins: [
    // Listed first: Expo applies Info.plist mods in reverse order, so this runs last.
    './plugins/withoutBiometrics',
    'expo-router',
    'expo-status-bar',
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
    apiUrl: process.env.EARSHOT_API_URL ?? 'http://localhost:8080',
    // Expo project @holaaomoran/earshot, used by EAS Build.
    eas: { projectId: '75ea936e-4897-4101-8bc4-426a4263b112' },
  },
  owner: 'holaaomoran',
});
