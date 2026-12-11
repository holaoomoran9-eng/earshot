import { useRouter } from 'expo-router';
import { actions, platform } from '../../src/state/actions';
import { useApp } from '../../src/state/appStore';
import { homeState } from '../../src/ui/homeState';
import { Screen } from '../../src/ui/kit';
import { DialScreen } from '../../src/ui/screens/DialScreen';

/** Home (SPEC §9 Nearby, design: the dial / radio silence). */
export default function Home() {
  const router = useRouter();
  const app = useApp();
  const home = homeState({
    platform,
    session: app.session,
    radio: app.radio,
    access: app.access,
    permissionRefused: app.permissionRefused,
    forceQuit: app.forceQuit,
  });
  const today = app.week.find((d) => d.today)?.count ?? 0;
  return (
    <Screen bottom={false}>
      <DialScreen
        platform={platform}
        home={home}
        encounters={app.encounters}
        reachedToday={app.session.active ? app.session.reachedToday : today}
        sharingUntil={app.session.sharingUntil}
        serverOffsetMs={app.session.serverOffsetMs}
        now={app.now}
        defaultHours={app.settings.autoOffHours}
        busy={false}
        noticeActions={{
          openAppSettings: () => void actions.openAppSettings(),
          requestMusicAccess: () => void actions.requestMusicAccess(),
          openMusicSettings: () => void actions.openMusicSettings(),
          retry: () => void actions.retry(),
        }}
        onGoOnAir={(h) => void actions.goOnAir(h)}
        onStop={() => void actions.stop()}
        onPause={() => void actions.pause()}
        onResume={() => void actions.resume()}
        onSettings={() => router.push('/settings')}
        onOpenCatch={(ref) => router.push({ pathname: '/catch/[ref]', params: { ref } })}
        onReact={(ref, kind) => void actions.react(ref, kind)}
      />
    </Screen>
  );
}
