// App entry: Expo Router, plus what must run without a screen (SPEC §9 "What calls tick()").
import 'expo-router/entry';
import { AppRegistry, Platform } from 'react-native';
import { radio, sharing } from './src/sharing';

// Android, screen off: the foreground service starts this Headless JS task every 30 seconds.
AppRegistry.registerHeadlessTask('EarshotTick', () => async () => {
  await sharing.tick();
});

// iPhone, background: each Bluetooth event the radio receives is a wake.
if (Platform.OS === 'ios') {
  radio.addListener('wake', () => {
    void sharing.tick();
  });
}
