import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { safePing } from '../diagnostics';
import type { Pingable } from '../native';
import { strings } from './strings';

interface Props {
  radio: Pingable;
  nowPlaying: Pingable;
}

export function DiagnosticsView({ radio, nowPlaying }: Props) {
  const rows = useMemo(
    () => [
      { label: strings.diagnostics.radio, result: safePing(radio) },
      { label: strings.diagnostics.nowPlaying, result: safePing(nowPlaying) },
    ],
    [radio, nowPlaying],
  );
  return (
    <ScrollView contentContainerStyle={styles.container}>
      {rows.map((r) => (
        <View
          key={r.label}
          style={styles.row}
          accessible
          accessibilityLabel={`${r.label}: ${r.result.value}`}
        >
          <Text style={styles.label}>{r.label}</Text>
          <Text testID={`ping-${r.label}`}>
            {r.result.ok ? r.result.value : `${strings.diagnostics.unavailable}: ${r.result.value}`}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  row: { gap: 4 },
  label: { fontWeight: '600' },
});
