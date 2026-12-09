import { MINIMUM_AGE } from '@earshot/protocol';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ensureRegistered } from '../../src/api/device';
import { Notice, PrimaryButton, Screen, T, TextButton } from '../../src/ui/kit';
import { OnboardingFrame } from '../../src/ui/screens/Onboarding';
import { strings } from '../../src/ui/strings';
import { colors } from '../../src/ui/theme';

const a = strings.onboarding.age;

/** Step 2: age confirmation, then registration with ageConfirmed (SPEC §7, §16). */
export default function AgeStep() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <OnboardingFrame
        step={2}
        actions={
          <>
            <PrimaryButton
              label={a.yes(MINIMUM_AGE)}
              large
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                setError(null);
                try {
                  await ensureRegistered();
                  router.push('/onboarding/bluetooth');
                } catch {
                  setError(a.failed);
                } finally {
                  setBusy(false);
                }
              }}
            />
            <TextButton label={a.no} onPress={() => setError(a.tooYoung(MINIMUM_AGE))} />
          </>
        }
      >
        <T v="onboardingTitle" accessibilityRole="header">
          {a.title(MINIMUM_AGE)}
        </T>
        <T v="bodyLarge" color={colors.textMuted}>
          {a.body}
        </T>
        {error ? <Notice text={error} /> : null}
      </OnboardingFrame>
    </Screen>
  );
}
