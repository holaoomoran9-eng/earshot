import type { ReactionKind } from '@earshot/protocol';
import { Alert, Linking, Platform } from 'react-native';
import { ensureRegistered } from '../api/device';
import {
  goOnAir as startSession,
  nowPlaying,
  runTick,
  sharing,
  social,
  stopSharing,
} from '../sharing';
import { requestBluetoothPermissions } from '../sharing/permissions';
import { MusicAccessError } from '../sharing/sharing';
import { AlreadyReactedError } from '../social/social';
import { strings } from '../ui/strings';
import { useApp } from './appStore';
import { refreshApp } from './refresh';

/** Runs a user action, shows a plain error on failure, then refreshes the screens. */
async function act(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return true;
  } catch (e) {
    if (!(e instanceof MusicAccessError) && !(e instanceof AlreadyReactedError))
      Alert.alert(strings.appName, strings.catchSheet.failed);
    return false;
  } finally {
    await refreshApp();
  }
}

export const actions = {
  goOnAir: (hours: number | null) =>
    act(async () => {
      useApp.getState().set({ forceQuit: false });
      await ensureRegistered();
      const p = await requestBluetoothPermissions();
      useApp.getState().set({ permissionRefused: p !== 'granted' });
      if (p !== 'granted') return;
      // Without music access the home screen shows the step instead (SPEC §6).
      if ((await nowPlaying.getAccess()) !== 'granted') return;
      await startSession(hours);
    }),
  stop: () => act(() => stopSharing()),
  pause: () => act(() => sharing.pause()),
  resume: () => act(() => sharing.resume()),
  retry: () => act(() => runTick()),
  react: (ref: string, kind: ReactionKind) => act(() => social.react(ref, kind)),
  hide: (ref: string) => act(() => social.hide(ref)),
  block: (ref: string) => act(() => social.block(ref)),
  report: (ref: string, reason: 'offensive' | 'not_music' | 'other') =>
    act(() => social.report(ref, reason)),
  requestMusicAccess: () => act(() => nowPlaying.requestAccess()),
  openMusicSettings: () => act(() => nowPlaying.openSettings()),
  openAppSettings: () => act(() => Linking.openSettings()),
};

export const platform: 'android' | 'ios' = Platform.OS === 'ios' ? 'ios' : 'android';
