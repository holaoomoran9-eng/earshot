import { SHARING_DURATIONS_HOURS } from '@earshot/protocol';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Encounter } from '../db/encounters';
import { phase } from '../sharing/nowPlaying';
import type { MusicAccess } from '../sharing/ports';
import type { SharingState } from '../sharing/sharing';
import { strings } from './strings';

const h = strings.home;
const m = strings.musicAccess;

export interface HomeViewProps {
  platform: 'android' | 'ios';
  session: SharingState | null;
  access: MusicAccess;
  /** The app was closed from the switcher while sharing (iPhone). */
  forceQuit: boolean;
  permissionDenied: boolean;
  encounters: Encounter[];
  hours: number | null;
  now: number;
  busy: boolean;
  onHours(hours: number | null): void;
  onStart(): void;
  onStop(): void;
  onRequestAccess(): void;
  onOpenSettings(): void;
}

/**
 * M3: a plain home screen. The switch, the music-access step, what is being shared, and the list
 * of resolved encounters. M4 replaces it with the designed screens.
 */
export function HomeView(p: HomeViewProps) {
  const active = p.session?.active ?? false;
  return (
    <FlatList
      contentContainerStyle={styles.page}
      data={p.encounters}
      keyExtractor={(e) => e.encounterRef}
      ListHeaderComponent={
        <View style={styles.header}>
          <StopNotice {...p} />
          {p.access !== 'granted' ? <MusicAccessStep {...p} /> : null}
          {p.permissionDenied ? <Text style={styles.warn}>{h.permissionDenied}</Text> : null}
          {active ? <SharingCard {...p} /> : <StartCard {...p} />}
          {p.platform === 'ios' ? <Text style={styles.note}>{h.iphoneAppleMusic}</Text> : null}
          <Text style={styles.section} accessibilityRole="header">
            {h.encounters}
          </Text>
          {p.encounters.length === 0 ? <Text style={styles.note}>{h.noEncounters}</Text> : null}
        </View>
      }
      renderItem={({ item }) => (
        <View
          style={styles.item}
          accessible
          accessibilityLabel={`${item.track.title}, ${item.track.artist}`}
        >
          <Text style={styles.title}>{item.track.title}</Text>
          <Text>
            {item.track.artist}
            {item.track.album ? ` · ${item.track.album}` : ''}
          </Text>
          <Text style={styles.note}>{h.ago(Math.floor((p.now - item.seenAt) / 60_000))}</Text>
        </View>
      )}
    />
  );
}

function StopNotice(p: HomeViewProps) {
  if (p.forceQuit) return <Text style={styles.warn}>{h.forceQuit}</Text>;
  if (p.session?.active) return null;
  const text = {
    expired: h.stoppedExpired,
    native: h.stoppedNative,
    music_access: h.stoppedMusicAccess,
    user: null,
  }[p.session?.stopReason ?? 'user'];
  return text ? <Text style={styles.warn}>{text}</Text> : null;
}

function MusicAccessStep(p: HomeViewProps) {
  const denied = p.access === 'denied';
  const android = p.platform === 'android';
  return (
    <View style={styles.card}>
      <Text style={styles.section}>{m.title}</Text>
      <Text>{android ? m.androidDisclosure : m.iosExplain}</Text>
      {denied ? <Text style={styles.warn}>{m.denied}</Text> : null}
      <Button
        label={android ? m.androidButton : denied ? m.openSettings : m.iosButton}
        onPress={android || !denied ? p.onRequestAccess : p.onOpenSettings}
        disabled={p.busy}
      />
    </View>
  );
}

function StartCard(p: HomeViewProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.section}>{h.sharingOff}</Text>
      <Text>{h.duration}</Text>
      <View style={styles.row}>
        {SHARING_DURATIONS_HOURS.map((hours) => (
          <Pressable
            key={String(hours)}
            accessibilityRole="radio"
            accessibilityState={{ selected: p.hours === hours }}
            accessibilityLabel={h.durationLabel(hours)}
            onPress={() => p.onHours(hours)}
            style={[styles.chip, p.hours === hours && styles.chipOn]}
          >
            <Text style={p.hours === hours ? styles.chipTextOn : undefined}>
              {h.durationLabel(hours)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Button label={h.start} onPress={p.onStart} disabled={p.busy || p.access !== 'granted'} />
    </View>
  );
}

function SharingCard(p: HomeViewProps) {
  const s = p.session!;
  const until = s.sharingUntil
    ? new Date(s.sharingUntil - s.serverOffsetMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;
  const np = s.np;
  let status: string;
  switch (phase(np)) {
    case 'published':
      status = `${h.nowSharing}: ${np.published!.track.title} — ${np.published!.track.artist}`;
      break;
    case 'paused':
      status = h.paused(np.published!.track.title);
      break;
    case 'candidate':
      status = h.aboutToShare(np.candidate!.track.title);
      break;
    default:
      status = np.notShared ? h.notShared(np.notShared.reason) : h.waitingForMusic;
  }
  return (
    <View style={styles.card}>
      <Text style={styles.section}>{h.sharingOn(until)}</Text>
      <Text accessibilityLiveRegion="polite">{status}</Text>
      <Button label={h.stop} onPress={p.onStop} disabled={p.busy} />
    </View>
  );
}

function Button(props: { label: string; onPress(): void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!props.disabled }}
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => [styles.button, (props.disabled || pressed) && styles.dim]}
    >
      <Text style={styles.buttonText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8 },
  header: { gap: 12, marginBottom: 4 },
  card: { gap: 8, padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  section: { fontWeight: '700', fontSize: 17 },
  title: { fontWeight: '600' },
  note: { opacity: 0.7 },
  warn: { color: '#b3261e' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
  },
  chipOn: { backgroundColor: '#333' },
  chipTextOn: { color: '#fff' },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#333',
  },
  dim: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '600' },
  item: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
});
