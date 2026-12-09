import { Redirect, Stack } from 'expo-router';
import { DiagnosticsView } from '../src/ui/DiagnosticsView';
import { nowPlaying, radio } from '../src/native';
import { strings } from '../src/ui/strings';

// Debug builds only (SPEC §9). M6 removes the route from release bundles entirely.
export default function Diagnostics() {
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen options={{ title: strings.diagnostics.title }} />
      <DiagnosticsView radio={radio} nowPlaying={nowPlaying} />
    </>
  );
}
