import { Redirect, Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { DiagnosticsView } from '../src/diagnostics/DiagnosticsView';
import { RadioPanel } from '../src/diagnostics/RadioPanel';
import { diagnosticsStrings } from '../src/diagnostics/strings';
import { nowPlaying, radio } from '../src/native';

// Debug builds only (SPEC §9). Release bundles do not contain this route at all: metro.config.js
// leaves it out of Expo Router's route context and refuses to bundle src/diagnostics/. The
// redirect is a last guard in case a non-dev bundle is ever built another way.
export default function Diagnostics() {
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: diagnosticsStrings.title }} />
      <DiagnosticsView radio={radio} nowPlaying={nowPlaying} />
      <RadioPanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ container: { padding: 16, paddingBottom: 48 } });
