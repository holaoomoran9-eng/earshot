import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTicker } from '../src/sharing/useTicker';

export default function RootLayout() {
  useTicker();
  return (
    <>
      <Stack />
      <StatusBar style="auto" />
    </>
  );
}
