import { phase } from '../sharing/nowPlaying';
import type { MusicAccess, NativeRadioState } from '../sharing/ports';
import type { SharingState } from '../sharing/sharing';

/** Something the home screen must say (SPEC §9 "States the home screen must handle"). */
export type Notice =
  | { kind: 'force_quit' }
  | { kind: 'stopped'; reason: 'expired' | 'native' | 'music_access' }
  | { kind: 'bluetooth_off' }
  | { kind: 'permission_denied' }
  | { kind: 'music_access_missing'; access: MusicAccess }
  | { kind: 'cannot_broadcast' }
  | { kind: 'offline'; waiting: number };

/** What this phone is broadcasting. */
export type Broadcast =
  | { kind: 'off' }
  | { kind: 'paused' }
  | { kind: 'nothing_playing'; iphoneAppleMusicOnly: boolean }
  | { kind: 'about_to_share'; title: string; artist: string }
  | { kind: 'sharing'; title: string; artist: string; pausedPlayer: boolean }
  | { kind: 'not_shared'; reason: string };

export interface HomeState {
  air: 'off' | 'on' | 'paused';
  notices: Notice[];
  broadcast: Broadcast;
}

export interface HomeInput {
  platform: 'android' | 'ios';
  session: SharingState;
  radio: NativeRadioState | null;
  access: MusicAccess;
  /** Nearby devices permission refused when the user tried to start (Android). */
  permissionRefused: boolean;
  /** iPhone: the app was closed from the switcher while sharing. */
  forceQuit: boolean;
}

/** Derives the home screen from the session, the radio and the permissions. Pure. */
export function homeState(i: HomeInput): HomeState {
  const s = i.session;
  const notices: Notice[] = [];
  if (i.forceQuit) notices.push({ kind: 'force_quit' });
  if (!s.active && s.stopReason && s.stopReason !== 'user' && !i.forceQuit)
    notices.push({ kind: 'stopped', reason: s.stopReason });
  if (i.radio?.bluetooth === 'off') notices.push({ kind: 'bluetooth_off' });
  if (
    i.permissionRefused ||
    i.radio?.permission === 'denied' ||
    i.radio?.bluetooth === 'unauthorized'
  )
    notices.push({ kind: 'permission_denied' });
  if (i.access !== 'granted') notices.push({ kind: 'music_access_missing', access: i.access });

  if (!s.active) return { air: 'off', notices, broadcast: { kind: 'off' } };

  if (i.radio && !i.radio.canAdvertise) notices.push({ kind: 'cannot_broadcast' });
  const waiting = s.pending.length + (i.radio?.queueSize ?? 0);
  if (s.lastError !== null) notices.push({ kind: 'offline', waiting });

  if (i.radio?.paused) return { air: 'paused', notices, broadcast: { kind: 'paused' } };

  const np = s.np;
  let broadcast: Broadcast;
  switch (phase(np)) {
    case 'published':
    case 'paused':
      broadcast = {
        kind: 'sharing',
        title: np.published!.track.title,
        artist: np.published!.track.artist,
        pausedPlayer: np.published!.pausedAt !== null,
      };
      break;
    case 'candidate':
      broadcast = {
        kind: 'about_to_share',
        title: np.candidate!.track.title,
        artist: np.candidate!.track.artist,
      };
      break;
    default:
      broadcast = np.notShared
        ? { kind: 'not_shared', reason: np.notShared.reason }
        : { kind: 'nothing_playing', iphoneAppleMusicOnly: i.platform === 'ios' };
  }
  return { air: 'on', notices, broadcast };
}
