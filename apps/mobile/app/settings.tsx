import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Alert, Linking } from 'react-native';
import { clearHistory, deleteMyData, settings } from '../src/sharing';
import { platform } from '../src/state/actions';
import { useApp } from '../src/state/appStore';
import { refreshApp } from '../src/state/refresh';
import { Screen } from '../src/ui/kit';
import { SettingsView } from '../src/ui/screens/SettingsView';
import { strings } from '../src/ui/strings';

const st = strings.settings;
const privacyUrl =
  (Constants.expoConfig?.extra as { privacyPolicyUrl?: string } | undefined)?.privacyPolicyUrl ??
  null;

export default function Settings() {
  const router = useRouter();
  const value = useApp((s) => s.settings);
  return (
    <Screen>
      <SettingsView
        platform={platform}
        value={value}
        privacyUrl={privacyUrl}
        onClose={() => router.back()}
        onChange={async (patch) => {
          await settings.update(patch);
          await refreshApp();
        }}
        onMusicApps={() => router.push('/allowed-apps')}
        onLicences={() => router.push('/licences')}
        onPrivacy={() => privacyUrl && void Linking.openURL(privacyUrl)}
        onDiagnostics={__DEV__ ? () => router.push('/diagnostics') : undefined}
        onClearHistory={() =>
          Alert.alert(st.clear, st.clearConfirm, [
            { text: st.cancel, style: 'cancel' },
            {
              text: st.clearYes,
              style: 'destructive',
              onPress: async () => {
                await clearHistory();
                await refreshApp();
              },
            },
          ])
        }
        onDeleteData={() =>
          Alert.alert(st.delete, st.deleteConfirm, [
            { text: st.cancel, style: 'cancel' },
            {
              text: st.deleteYes,
              style: 'destructive',
              onPress: async () => {
                try {
                  await deleteMyData();
                } catch {
                  Alert.alert(st.delete, st.deleteFailed);
                  return;
                }
                await refreshApp();
                router.replace('/onboarding');
              },
            },
          ])
        }
      />
    </Screen>
  );
}
