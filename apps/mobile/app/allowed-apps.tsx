import { ANDROID_MUSIC_APPS } from '@earshot/protocol';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { allowedApps, nowPlaying } from '../src/sharing';
import { IconButton, Screen, T } from '../src/ui/kit';
import { strings } from '../src/ui/strings';
import { colors, radius, size, space } from '../src/ui/theme';

const s = strings.settings;

/** Android: which allowlisted music apps Earshot may read (SPEC §3 item 7). */
export default function AllowedApps() {
  const router = useRouter();
  const [allowed, setAllowed] = useState<string[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);

  useEffect(() => {
    void allowedApps.get().then(setAllowed);
    setInstalled(nowPlaying.getInstalledApps(ANDROID_MUSIC_APPS.map((a) => a.package)));
  }, []);

  return (
    <Screen>
      <ScrollView contentContainerStyle={st.page}>
        <View style={st.head}>
          <T v="title" accessibilityRole="header" style={{ flex: 1 }}>
            {s.allowedApps}
          </T>
          <IconButton name="close" label={strings.catchSheet.close} onPress={() => router.back()} />
        </View>
        <T v="body" color={colors.textMuted}>
          {s.musicAppsHelp}
        </T>
        {ANDROID_MUSIC_APPS.map((app) => (
          <View key={app.package} style={st.row}>
            <T v="bodyStrong" style={{ flex: 1 }}>
              {app.label}
              {installed.includes(app.package) ? '' : ` (${s.notInstalled})`}
            </T>
            <Switch
              accessibilityLabel={app.label}
              value={allowed.includes(app.package)}
              onValueChange={(on) => void allowedApps.toggle(app.package, on).then(setAllowed)}
              trackColor={{ true: colors.echo, false: colors.line }}
              thumbColor={colors.text}
            />
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  page: { padding: space.screen, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.buttonHeight,
    paddingHorizontal: space.lg,
    backgroundColor: colors.panel,
    borderRadius: radius.button,
  },
});
