import { useRouter } from 'expo-router';
import { useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { Screen, T, TextButton } from '../../src/ui/kit';
import { Welcome } from '../../src/ui/screens/Onboarding';
import { strings } from '../../src/ui/strings';
import { colors, space } from '../../src/ui/theme';

export default function WelcomeStep() {
  const router = useRouter();
  const [left, setLeft] = useState(false);
  if (left)
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: space.screen, gap: space.lg }}>
          <T v="bodyLarge">{strings.onboarding.welcome.left}</T>
          <TextButton
            label={strings.onboarding.welcome.back}
            onPress={() => setLeft(false)}
            color={colors.echo}
          />
        </View>
      </Screen>
    );
  return (
    <Screen>
      <Welcome
        onYes={() => router.push('/onboarding/age')}
        onNo={() => {
          // Leave onboarding: nothing is registered.
          if (Platform.OS === 'android') BackHandler.exitApp();
          else setLeft(true);
        }}
      />
    </Screen>
  );
}
