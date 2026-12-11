import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { requestBluetoothPermissions } from '../../src/sharing/permissions';
import { Notice, PrimaryButton, Screen, T, TextButton } from '../../src/ui/kit';
import { OnboardingFrame } from '../../src/ui/screens/Onboarding';
import { strings } from '../../src/ui/strings';
import { colors } from '../../src/ui/theme';

const b = strings.onboarding.bluetooth;

/** Step 3: Bluetooth permission and the renaming hint (SPEC §9, §10). */
export default function BluetoothStep() {
  const router = useRouter();
  const [denied, setDenied] = useState(false);
  const next = () => router.push('/onboarding/music');
  const android = Platform.OS === 'android';
  return (
    <Screen>
      <OnboardingFrame
        step={3}
        actions={
          android ? (
            <>
              <PrimaryButton
                label={b.allow}
                large
                onPress={async () => {
                  const r = await requestBluetoothPermissions();
                  if (r === 'granted') next();
                  else setDenied(true);
                }}
              />
              {denied ? <TextButton label={b.skip} onPress={next} /> : null}
            </>
          ) : (
            <PrimaryButton label={b.iosNext} large onPress={next} />
          )
        }
      >
        <T v="onboardingTitle" accessibilityRole="header">
          {b.title}
        </T>
        <T v="bodyLarge" color={colors.textMuted}>
          {b.body}
        </T>
        <T v="bodyLarge">{b.stops}</T>
        <Notice text={b.rename} tone="echo" />
        {!android ? (
          <T v="body" color={colors.textMuted}>
            {b.iosNote}
          </T>
        ) : null}
        {denied ? <Notice text={b.denied} /> : null}
      </OnboardingFrame>
    </Screen>
  );
}
