import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { nowPlaying, radio, settings } from '../../src/sharing';
import type { MusicAccess } from '../../src/sharing/ports';
import { refreshApp } from '../../src/state/refresh';
import { Notice, PrimaryButton, Screen, T, TextButton } from '../../src/ui/kit';
import { OnboardingFrame } from '../../src/ui/screens/Onboarding';
import { strings } from '../../src/ui/strings';
import { colors, space } from '../../src/ui/theme';

const m = strings.onboarding.music;

/** Step 4: music access (with the Android disclosure), the allowlist, and notifications. */
export default function MusicStep() {
  const router = useRouter();
  const android = Platform.OS === 'android';
  const [access, setAccess] = useState<MusicAccess>('undetermined');
  const [notify, setNotify] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const check = () => void nowPlaying.getAccess().then(setAccess);
      check();
      // Back from the system settings page.
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => sub.remove();
    }, []),
  );

  const finish = async () => {
    await settings.update({ onboarded: true });
    await refreshApp();
    router.replace('/');
  };

  return (
    <Screen>
      <OnboardingFrame
        step={4}
        actions={
          <>
            <PrimaryButton label={m.done} large onPress={finish} />
            {access !== 'granted' ? <TextButton label={m.later} onPress={finish} /> : null}
          </>
        }
      >
        <T v="onboardingTitle" accessibilityRole="header">
          {m.title}
        </T>
        {/* Shown before the notification-access page opens (SPEC §9). */}
        <T v="bodyLarge" color={colors.textMuted}>
          {android ? m.androidBody : m.iosBody}
        </T>
        {!android ? <T v="body">{m.iosLimit}</T> : null}
        {access === 'granted' ? (
          <Notice text={m.granted} tone="echo" />
        ) : (
          <PrimaryButton
            label={android ? m.androidButton : m.iosButton}
            onPress={async () => setAccess(await nowPlaying.requestAccess())}
          />
        )}
        {android ? (
          <TextButton
            label={m.apps}
            color={colors.echo}
            onPress={() => router.push('/allowed-apps')}
          />
        ) : null}
        <View style={{ gap: space.sm }}>
          {notify ? (
            <Notice text={m.notificationsOn} tone="echo" />
          ) : (
            <TextButton
              label={m.notifications}
              color={colors.echo}
              onPress={async () => setNotify((await radio.requestNotifications()) === 'granted')}
            />
          )}
        </View>
        <T v="body" color={colors.textMuted}>
          {m.never}
        </T>
      </OnboardingFrame>
    </Screen>
  );
}
