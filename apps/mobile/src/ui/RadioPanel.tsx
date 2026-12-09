import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ensureRegistered, forgetSecret, getSecret } from '../api/device';
import { encounters } from '../db/encounters';
import { encounters as encounterStore, radio, runTick, sharing } from '../sharing';
import { phase } from '../sharing/nowPlaying';
import type { NativeRadioState } from '../sharing/ports';
import { requestBluetoothPermissions } from '../sharing/permissions';
import type { Encounter } from '../db/encounters';
import type { SharingState } from '../sharing/sharing';
import { strings } from './strings';

const s = strings.diagnostics;

function randomToken(): string {
  return Array.from({ length: 20 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

const time = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleTimeString() : '–');

/** Debug builds only (SPEC §9): live radio state and buttons to drive a session by hand. */
export function RadioPanel() {
  const [state, setState] = useState<NativeRadioState | null>(null);
  const [session, setSession] = useState<SharingState | null>(null);
  const [registered, setRegistered] = useState(false);
  const [catches, setCatches] = useState<Encounter[]>([]);
  const [busy, setBusy] = useState(false);
  const [forceQuit, setForceQuit] = useState(false);

  const refresh = useCallback(async () => {
    setState(radio.getState());
    setSession({ ...(await sharing.state()) });
    setRegistered(!!(await getSecret()));
    setCatches(await encounterStore.list(30));
  }, []);

  useEffect(() => {
    setForceQuit(radio.consumeTerminatedWhileSharing());
    void refresh();
    const timer = setInterval(() => void refresh(), 2_000);
    const subs = [
      radio.addListener('stateChange', () => void refresh()),
      radio.addListener('sighting', () => void refresh()),
    ];
    return () => {
      clearInterval(timer);
      subs.forEach((x) => x.remove());
    };
  }, [refresh]);

  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(s.title, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const start = run(async () => {
    await ensureRegistered();
    const p = await requestBluetoothPermissions();
    if (p !== 'granted') throw new Error(s.permissionDenied);
    // A Diagnostics session may run without music access, to publish the test track.
    await sharing.start(3, { requireMusicAccess: false });
  });

  // New registration and fresh tokens, so a test row can be repeated at once.
  const reset = run(async () => {
    await sharing.reset();
    radio.wipe();
    await forgetSecret();
    await encounters.clear();
    await ensureRegistered();
  });

  const rows: [string, string][] = state
    ? [
        ['Bluetooth', state.bluetooth],
        ['Permission', state.permission],
        ['Sharing', state.sharing ? `on until ${time(state.sharingUntil)}` : 'off'],
        [
          'Advertising',
          `${state.advertising} (enabled ${state.advertisingEnabled}, can ${state.canAdvertise})`,
        ],
        ['Scanning', String(state.scanning)],
        ['Current token', state.currentToken ?? '–'],
        ['Slots covered', String(state.slotsCovered)],
        ['Queue (native)', String(state.queueSize)],
        ['Pending (resolve)', String(session?.pending.length ?? 0)],
        ['Server offset', `${Math.round(state.serverOffsetMs)} ms`],
        ['Now playing', session ? phase(session.np) : '–'],
        [
          'Published',
          session?.np.published
            ? `${session.np.published.track.title} (${session.np.published.status})`
            : (session?.np.notShared?.reason ?? '–'),
        ],
        ['Last tick', time(session?.lastTickAt)],
        ['Last wake', time(state.lastWakeAt)],
        ['Reached today', String(session?.reachedToday ?? 0)],
        ['Radio error', state.lastError ?? '–'],
        ['Tick error', session?.lastError ?? '–'],
        ...Object.entries(state.counters).map(([k, v]): [string, string] => [k, String(v)]),
      ]
    : [];

  const testTrack = {
    title: s.testTrackTitle,
    artist: s.testTrackArtist(Platform.OS),
  };

  return (
    <View style={styles.panel}>
      {forceQuit ? <Text style={styles.warn}>{s.forceQuit}</Text> : null}
      <Text style={styles.label}>{registered ? s.registered : s.notRegistered}</Text>
      <View style={styles.buttons}>
        {!registered ? (
          <Button label={s.register} onPress={run(ensureRegistered)} disabled={busy} />
        ) : null}
        {state?.sharing ? (
          <Button label={s.stop} onPress={run(() => sharing.stop())} disabled={busy} />
        ) : (
          <Button label={s.start} onPress={start} disabled={busy} />
        )}
        {session?.testTrack ? (
          <Button
            label={s.unpublish}
            onPress={run(() => sharing.setTestTrack(null))}
            disabled={busy}
          />
        ) : (
          <Button
            label={s.publish}
            onPress={run(() => sharing.setTestTrack(testTrack))}
            disabled={busy || !state?.sharing}
          />
        )}
        <Button
          label={s.inject}
          onPress={run(async () => radio.injectSighting(randomToken(), -60))}
          disabled={busy || !state?.sharing}
        />
        <Button label={s.tick} onPress={run(runTick)} disabled={busy} />
        <Button label={s.reset} onPress={reset} disabled={busy} />
      </View>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.row}>
          <Text style={styles.key}>{k}</Text>
          <Text style={styles.value} selectable>
            {v}
          </Text>
        </View>
      ))}
      <Text style={styles.label}>{s.catches}</Text>
      {catches.length === 0 ? <Text>{s.noCatches}</Text> : null}
      {catches.map((c) => (
        <Text key={c.encounterRef} style={styles.catch}>
          {time(c.seenAt)} · {c.track.title} — {c.track.artist}
        </Text>
      ))}
    </View>
  );
}

function Button({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, (disabled || pressed) && styles.buttonDim]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  button: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#333',
  },
  buttonDim: { opacity: 0.5 },
  buttonText: { color: '#fff' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  key: { fontWeight: '600' },
  value: { flexShrink: 1, textAlign: 'right' },
  label: { fontWeight: '700', marginTop: 8 },
  warn: { color: '#b00', fontWeight: '600' },
  catch: { fontSize: 13 },
});
