import { View } from 'react-native';
import { Notice } from '../kit';
import type { Notice as N } from '../homeState';
import { strings } from '../strings';
import { space } from '../theme';

export interface NoticeActions {
  openAppSettings(): void;
  requestMusicAccess(): void;
  openMusicSettings(): void;
  retry(): void;
}

/** The home screen's error and status notices (not designed yet: plain, from the tokens). */
export function Notices({
  notices,
  platform,
  actions,
}: {
  notices: N[];
  platform: 'android' | 'ios';
  actions: NoticeActions;
}) {
  if (notices.length === 0) return null;
  const n = strings.notices;
  return (
    <View style={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.md }}>
      {notices.map((x) => {
        switch (x.kind) {
          case 'force_quit':
            return <Notice key={x.kind} text={n.forceQuit} />;
          case 'stopped':
            return (
              <Notice
                key={x.kind}
                text={
                  x.reason === 'expired'
                    ? n.stoppedExpired
                    : x.reason === 'native'
                      ? n.stoppedNative
                      : n.stoppedMusicAccess
                }
              />
            );
          case 'bluetooth_off':
            return <Notice key={x.kind} text={n.bluetoothOff} />;
          case 'permission_denied':
            return (
              <Notice
                key={x.kind}
                text={platform === 'ios' ? n.permissionDeniedIos : n.permissionDenied}
                action={n.openSettings}
                onAction={actions.openAppSettings}
              />
            );
          case 'music_access_missing':
            return (
              <Notice
                key={x.kind}
                text={platform === 'ios' ? n.musicAccessIos : n.musicAccessAndroid}
                action={
                  platform === 'ios' && x.access === 'denied' ? n.openSettings : n.allowAccess
                }
                onAction={
                  platform === 'ios' && x.access === 'denied'
                    ? actions.openMusicSettings
                    : actions.requestMusicAccess
                }
              />
            );
          case 'cannot_broadcast':
            return <Notice key={x.kind} text={n.cannotBroadcast} tone="echo" />;
          case 'offline':
            return (
              <Notice
                key={x.kind}
                text={n.offline(x.waiting)}
                action={n.tryAgain}
                onAction={actions.retry}
                tone="echo"
              />
            );
        }
      })}
    </View>
  );
}
