import { ANDROID_MUSIC_APPS } from '@earshot/protocol';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { allowedApps, nowPlaying } from '../src/sharing';
import { strings } from '../src/ui/strings';

const s = strings.settings;

/** M3: the Android allowlist setting (SPEC §3 item 7). M4 adds the other settings. */
export default function Settings() {
  const [allowed, setAllowed] = useState<string[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);

  useEffect(() => {
    void allowedApps.get().then(setAllowed);
    setInstalled(nowPlaying.getInstalledApps(ANDROID_MUSIC_APPS.map((a) => a.package)));
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: s.title }} />
      <Text style={styles.section} accessibilityRole="header">
        {s.allowedApps}
      </Text>
      <Text style={styles.note}>{s.allowedAppsHelp}</Text>
      {ANDROID_MUSIC_APPS.map((app) => (
        <View key={app.package} style={styles.row}>
          <Text style={styles.label}>
            {app.label}
            {installed.includes(app.package) ? '' : ` (${s.notInstalled})`}
          </Text>
          <Switch
            accessibilityLabel={app.label}
            value={allowed.includes(app.package)}
            onValueChange={(on) => void allowedApps.toggle(app.package, on).then(setAllowed)}
          />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  section: { fontWeight: '700', fontSize: 17 },
  note: { opacity: 0.7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  label: { flexShrink: 1 },
});
