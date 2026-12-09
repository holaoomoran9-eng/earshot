import { Stack } from 'expo-router';
import { colors } from '../../src/ui/theme';

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ink } }} />
  );
}
