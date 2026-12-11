// App entry: Expo Router, plus what must run without a screen (SPEC §9 "What calls tick()").
import 'expo-router/entry';
import { AppRegistry, Platform } from 'react-native';
import { allowedApps, nowPlaying, radio, runTick } from './src/sharing';

if (Platform.OS === 'android') void allowedApps.sync();

// Android, screen off: the foreground service starts this Headless JS task every 30 seconds.
AppRegistry.registerHeadlessTask('EarshotTick', () => async () => {
  await runTick();
});

// The track or playback state changed while the process runs (both platforms).
nowPlaying.addListener('change', () => {
  void runTick();
});

// iPhone, background: each Bluetooth event the radio receives is a wake.
if (Platform.OS === 'ios') {
  radio.addListener('wake', () => {
    void runTick();
  });
}
