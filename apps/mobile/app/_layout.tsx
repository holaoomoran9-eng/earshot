import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { nowPlaying, purgeIfDue, radio, takeInSync } from '../src/sharing';
import { useTicker } from '../src/sharing/useTicker';
import { forgetOrphanSecret } from '../src/api/device';
import { useApp } from '../src/state/appStore';
import { refreshApp } from '../src/state/refresh';
import { colors } from '../src/ui/theme';

export default function RootLayout() {
  const [fonts] = useFonts({
    BricolageGrotesque_400Regular,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    DMMono_400Regular,
    DMMono_500Medium,
  });
  const loaded = useApp((s) => s.loaded);
  const onboarded = useApp((s) => s.settings.onboarded);
  const segments = useSegments();
  const router = useRouter();
  useTicker();

  useEffect(() => {
    useApp.getState().set({ forceQuit: radio.consumeTerminatedWhileSharing() });
    void forgetOrphanSecret();
    void purgeIfDue();
    const update = async () => {
      await refreshApp();
      const sync = takeInSync();
      if (sync) router.push({ pathname: '/in-sync', params: { ref: sync.encounterRef } });
    };
    void update();
    const timer = setInterval(() => void update(), 3_000);
    const subs = [
      radio.addListener('stateChange', () => void update()),
      radio.addListener('sighting', () => void update()),
      nowPlaying.addListener('change', () => void update()),
    ];
    const app = AppState.addEventListener('change', (s) => s === 'active' && void update());
    return () => {
      clearInterval(timer);
      subs.forEach((x) => x.remove());
      app.remove();
    };
  }, [router]);

  // First run, or after "Delete my data": onboarding.
  useEffect(() => {
    if (!loaded) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!onboarded && !inOnboarding) router.replace('/onboarding');
  }, [loaded, onboarded, segments, router]);

  if (!fonts || !loaded) return <View style={{ flex: 1, backgroundColor: colors.ink }} />;
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.ink },
          headerStyle: { backgroundColor: colors.ink },
          headerTintColor: colors.text,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="catch/[ref]" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="in-sync"
          options={{
            presentation: 'fullScreenModal',
            contentStyle: { backgroundColor: colors.echo },
          }}
        />
        <Stack.Screen name="settings" />
        <Stack.Screen name="allowed-apps" />
        <Stack.Screen name="licences" />
        {/* Debug builds only: release bundles have no diagnostics route (metro.config.js). */}
        {__DEV__ ? (
          <Stack.Screen name="diagnostics" options={{ headerShown: true, title: 'Diagnostics' }} />
        ) : null}
      </Stack>
      <StatusBar style="light" />
    </>
  );
}
