import { Redirect, Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { nowPlaying, radio } from '../src/native';
import { DiagnosticsView } from '../src/ui/DiagnosticsView';
import { RadioPanel } from '../src/ui/RadioPanel';
import { strings } from '../src/ui/strings';

// Debug builds only (SPEC §9). M6 removes the route from release bundles entirely.
export default function Diagnostics() {
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: strings.diagnostics.title }} />
      <DiagnosticsView radio={radio} nowPlaying={nowPlaying} />
      <RadioPanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ container: { padding: 16, paddingBottom: 48 } });
