import { DEFAULT_SHARING_HOURS } from '@earshot/protocol';
import { Link, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Platform, StyleSheet, View } from 'react-native';
import { ensureRegistered } from '../src/api/device';
import type { Encounter } from '../src/db/encounters';
import { nowPlaying, radio, recentEncounters, sharing } from '../src/sharing';
import { requestBluetoothPermissions } from '../src/sharing/permissions';
import type { MusicAccess } from '../src/sharing/ports';
import { MusicAccessError, type SharingState } from '../src/sharing/sharing';
import { HomeView } from '../src/ui/HomeView';
import { strings } from '../src/ui/strings';

export default function Home() {
  const [session, setSession] = useState<SharingState | null>(null);
  const [access, setAccess] = useState<MusicAccess>('granted');
  const [list, setList] = useState<Encounter[]>([]);
  const [hours, setHours] = useState<number | null>(DEFAULT_SHARING_HOURS);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [forceQuit, setForceQuit] = useState(false);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(async () => {
    setSession({ ...(await sharing.state()) });
    setAccess(await nowPlaying.getAccess());
    setList(await recentEncounters());
    setNow(Date.now());
  }, []);

  useEffect(() => {
    setForceQuit(radio.consumeTerminatedWhileSharing());
    void refresh();
    const timer = setInterval(() => void refresh(), 3_000);
    const subs = [
      nowPlaying.addListener('change', () => void refresh()),
      radio.addListener('stateChange', () => void refresh()),
    ];
    // Coming back from the system settings page after granting access.
    const app = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => {
      clearInterval(timer);
      subs.forEach((x) => x.remove());
      app.remove();
    };
  }, [refresh]);

  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof MusicAccessError))
        Alert.alert(strings.appName, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  return (
    <View style={styles.page}>
      <Stack.Screen
        options={{
          title: strings.home.title,
          headerRight: () => (
            <View style={styles.links}>
              {Platform.OS === 'android' ? (
                <Link href="/settings" accessibilityLabel={strings.home.settings}>
                  {strings.home.settings}
                </Link>
              ) : null}
              {__DEV__ ? (
                <Link href="/diagnostics" accessibilityLabel={strings.diagnostics.title}>
                  {strings.diagnostics.title}
                </Link>
              ) : null}
            </View>
          ),
        }}
      />
      <HomeView
        platform={Platform.OS === 'ios' ? 'ios' : 'android'}
        session={session}
        access={access}
        forceQuit={forceQuit}
        permissionDenied={denied}
        encounters={list}
        hours={hours}
        now={now}
        busy={busy}
        onHours={setHours}
        onStart={run(async () => {
          setForceQuit(false);
          await ensureRegistered();
          const p = await requestBluetoothPermissions();
          setDenied(p !== 'granted');
          if (p !== 'granted') return;
          await sharing.start(hours);
        })}
        onStop={run(() => sharing.stop())}
        onRequestAccess={run(() => nowPlaying.requestAccess())}
        onOpenSettings={run(() => nowPlaying.openSettings())}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  links: { flexDirection: 'row', gap: 16 },
});
