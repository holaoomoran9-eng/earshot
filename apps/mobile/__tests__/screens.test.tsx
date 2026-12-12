import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Encounter } from '../src/db/encounters';
import { DEFAULT_SETTINGS } from '../src/settings/settings';
import type { HomeState } from '../src/ui/homeState';
import { CatchSheet } from '../src/ui/screens/CatchSheet';
import { DialScreen, type DialScreenProps } from '../src/ui/screens/DialScreen';
import { EchoesScreen } from '../src/ui/screens/EchoesScreen';
import { InSyncScreen } from '../src/ui/screens/InSyncScreen';
import { Welcome } from '../src/ui/screens/Onboarding';
import { SettingsView } from '../src/ui/screens/SettingsView';
import { TapeScreen } from '../src/ui/screens/TapeScreen';
import { strings } from '../src/ui/strings';

const NOW = new Date(2026, 11, 9, 9, 10).getTime();
const track = { title: 'Night Bus to Anywhere', artist: 'The Low Tide Club' };
const catchAt = (ref: string, minutesAgo: number, extra: Partial<Encounter> = {}): Encounter => ({
  encounterRef: ref,
  track,
  seenAt: NOW - minutesAgo * 60_000,
  reactionSent: null,
  hidden: false,
  ...extra,
});

const inset = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const r = (el: ReactElement) =>
  render(<SafeAreaProvider initialMetrics={inset}>{el}</SafeAreaProvider>);

function dial(home: Partial<HomeState> = {}, over: Partial<DialScreenProps> = {}): DialScreenProps {
  return {
    platform: 'android',
    home: {
      air: 'on',
      notices: [],
      broadcast: { kind: 'nothing_playing', iphoneAppleMusicOnly: false },
      ...home,
    },
    encounters: [],
    reachedToday: 12,
    sharingUntil: NOW + (2 * 60 + 41) * 60_000,
    serverOffsetMs: 0,
    now: NOW,
    defaultHours: 3,
    busy: false,
    noticeActions: {
      openAppSettings: jest.fn(),
      requestMusicAccess: jest.fn(),
      openMusicSettings: jest.fn(),
      retry: jest.fn(),
    },
    onGoOnAir: jest.fn(),
    onStop: jest.fn(),
    onPause: jest.fn(),
    onResume: jest.fn(),
    onSettings: jest.fn(),
    onOpenCatch: jest.fn(),
    onReact: jest.fn(),
    ...over,
  };
}

describe('Dial screen: each home state (SPEC §9)', () => {
  it('on air: broadcasting strip, time left, the latest catch selected, ON AIR stops at once', async () => {
    const p = dial(
      {
        broadcast: { kind: 'sharing', title: 'Kite Season', artist: 'Halden', pausedPlayer: false },
      },
      {
        encounters: [
          catchAt('old', 60, { track: { title: 'Paper Lanterns', artist: 'Mireille Sato' } }),
          catchAt('new', 4),
        ],
      },
    );
    await r(<DialScreen {...p} />);
    expect(screen.getByText('Kite Season · Halden')).toBeTruthy();
    expect(screen.getByText('2 h 41 left')).toBeTruthy();
    expect(screen.getByText('Night Bus to Anywhere')).toBeTruthy();
    expect(screen.getByText('CAUGHT AT 09:06 · 4 MIN AGO')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.air.onA11y));
    expect(p.onStop).toHaveBeenCalled();
  });

  it('selecting a marker moves the hero; an echo is sent for the selected catch', async () => {
    const p = dial(
      {},
      {
        encounters: [
          catchAt('old', 60, { track: { title: 'Paper Lanterns', artist: 'Mireille Sato' } }),
          catchAt('new', 4),
        ],
      },
    );
    await r(<DialScreen {...p} />);
    await fireEvent.press(
      screen.getByLabelText(strings.dial.marker('Paper Lanterns', 'Mireille Sato', '08:10')),
    );
    expect(screen.getByText('Paper Lanterns')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.dial.echoA11y('Fire', false)));
    expect(p.onReact).toHaveBeenCalledWith('old', 'fire');
    await fireEvent.press(screen.getByLabelText(strings.dial.openIn));
    expect(p.onOpenCatch).toHaveBeenCalledWith('old');
  });

  it('echo already sent: the button stays filled and the others are disabled', async () => {
    const p = dial({}, { encounters: [catchAt('a', 4, { reactionSent: 'love' })] });
    await r(<DialScreen {...p} />);
    expect(screen.getByText(strings.dial.echoSent)).toBeTruthy();
    expect(screen.getByLabelText(strings.dial.echoA11y('Fire', false))).toBeDisabled();
  });

  it('cover art from the catalogue is shown in the hero and on the dial (M5)', async () => {
    const url = 'https://coverartarchive.org/release/abc/front-250';
    const p = dial({}, { encounters: [catchAt('a', 4, { track: { ...track, artworkUrl: url } })] });
    await r(<DialScreen {...p} />);
    // Hero and dial marker both load the catalogue cover.
    const uses = JSON.stringify(screen.toJSON()).split(url).length - 1;
    expect(uses).toBeGreaterThanOrEqual(2);
  });

  it('no catch yet today', async () => {
    await r(<DialScreen {...dial({}, { encounters: [catchAt('yesterday', 24 * 60)] })} />);
    expect(screen.getByText(strings.dial.noCatchTitle)).toBeTruthy();
  });

  it('sharing on, nothing playing; iPhone says Apple Music only', async () => {
    await r(
      <DialScreen
        {...dial(
          { broadcast: { kind: 'nothing_playing', iphoneAppleMusicOnly: true } },
          { platform: 'ios' },
        )}
      />,
    );
    expect(screen.getByText(strings.dial.waiting)).toBeTruthy();
    expect(screen.getByText(strings.dial.iphoneAppleMusic)).toBeTruthy();
  });

  it('track not shared, with the reason', async () => {
    await r(
      <DialScreen {...dial({ broadcast: { kind: 'not_shared', reason: 'not_in_catalogue' } })} />,
    );
    expect(screen.getByText(strings.dial.notShared)).toBeTruthy();
    expect(screen.getByText(strings.dial.notSharedReason('not_in_catalogue'))).toBeTruthy();
  });

  it('offline with sightings waiting, and a retry', async () => {
    const p = dial({ notices: [{ kind: 'offline', waiting: 3 }] });
    await r(<DialScreen {...p} />);
    expect(screen.getByText(strings.notices.offline(3))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.notices.tryAgain));
    expect(p.noticeActions.retry).toHaveBeenCalled();
  });

  it('discover-only Android phone, Bluetooth off', async () => {
    await r(
      <DialScreen
        {...dial({ notices: [{ kind: 'cannot_broadcast' }, { kind: 'bluetooth_off' }] })}
      />,
    );
    expect(screen.getByText(strings.notices.cannotBroadcast)).toBeTruthy();
    expect(screen.getByText(strings.notices.bluetoothOff)).toBeTruthy();
  });

  it('paused: PAUSED pill resumes', async () => {
    const p = dial({ air: 'paused', broadcast: { kind: 'paused' } });
    await r(<DialScreen {...p} />);
    expect(screen.getByText(strings.dial.sessionPaused)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.air.pausedA11y));
    expect(p.onResume).toHaveBeenCalled();
  });

  it('radio silence: pick a duration and go on air', async () => {
    const p = dial({ air: 'off', broadcast: { kind: 'off' } }, { sharingUntil: null });
    await r(<DialScreen {...p} />);
    expect(screen.getByText(strings.silence.stopsAfter(3))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.silence.durationA11y(null)));
    expect(screen.getByText(strings.silence.stopsAfter(null))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.silence.goOnAirA11y));
    expect(p.onGoOnAir).toHaveBeenCalledWith(null);
  });

  it('radio silence: permission denied, music access missing, force-quit, timer ended', async () => {
    const p = dial({
      air: 'off',
      broadcast: { kind: 'off' },
      notices: [
        { kind: 'force_quit' },
        { kind: 'permission_denied' },
        { kind: 'music_access_missing', access: 'undetermined' },
      ],
    });
    await r(<DialScreen {...p} />);
    expect(screen.getByText(strings.notices.forceQuit)).toBeTruthy();
    expect(screen.getByText(strings.notices.permissionDenied)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.notices.allowAccess));
    expect(p.noticeActions.requestMusicAccess).toHaveBeenCalled();
  });
});

describe('Echoes', () => {
  const week = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((_, i) => ({
    key: `d${i}`,
    weekday: i,
    count: i <= 2 ? [9, 15, 23][i]! : null,
    today: i === 2,
    future: i > 2,
  }));
  it('shows reach, the week and the echoes that came back', async () => {
    await r(
      <EchoesScreen
        reachedToday={23}
        week={week}
        receiveReactions
        now={NOW}
        items={[
          {
            id: '1',
            kind: 'same',
            title: 'Kite Season',
            artist: 'Halden',
            at: NOW - 60_000,
            read: false,
          },
        ]}
      />,
    );
    expect(screen.getByText('23', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(strings.echoes.caught(23))).toBeTruthy();
    expect(screen.getByText(strings.echoes.side(1))).toBeTruthy();
    expect(screen.getByText(strings.echoes.row.same)).toBeTruthy();
    expect(screen.getByText('W 23', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText(strings.echoes.dayA11y('Wednesday', 23))).toBeTruthy();
  });

  it('nothing reached yet, and reactions switched off', async () => {
    await r(
      <EchoesScreen reachedToday={0} week={week} receiveReactions={false} now={NOW} items={[]} />,
    );
    expect(screen.getByText(strings.echoes.nobody)).toBeTruthy();
    expect(screen.getByText(strings.echoes.off)).toBeTruthy();
  });
});

describe('encounter actions and the rest', () => {
  it('catch sheet: open in, copy, hide, block, report', async () => {
    const h = {
      onOpen: jest.fn(),
      onCopy: jest.fn(),
      onHide: jest.fn(),
      onBlock: jest.fn(),
      onReport: jest.fn(),
      onClose: jest.fn(),
    };
    await r(<CatchSheet item={catchAt('a', 1)} copied={false} {...h} />);
    await fireEvent.press(screen.getByLabelText('Spotify'));
    expect(h.onOpen).toHaveBeenCalledWith('spotify');
    await fireEvent.press(screen.getByLabelText(strings.catchSheet.copy));
    await fireEvent.press(screen.getByLabelText(strings.catchSheet.hide));
    await fireEvent.press(screen.getByLabelText(strings.catchSheet.block));
    await fireEvent.press(screen.getByLabelText(strings.catchSheet.reasons.not_music));
    expect(h.onCopy).toHaveBeenCalled();
    expect(h.onHide).toHaveBeenCalled();
    expect(h.onBlock).toHaveBeenCalled();
    expect(h.onReport).toHaveBeenCalledWith('not_music');
  });

  it('In sync: sends a Same echo or closes', async () => {
    const onSendSame = jest.fn();
    const onClose = jest.fn();
    await r(
      <InSyncScreen
        catchItem={catchAt('a', 0)}
        busy={false}
        onSendSame={onSendSame}
        onClose={onClose}
      />,
    );
    await fireEvent.press(screen.getByLabelText(strings.inSync.send));
    await fireEvent.press(screen.getByLabelText(strings.inSync.keepWalking));
    expect(onSendSame).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('Welcome says what strangers get and never get, and the honest part', async () => {
    const onYes = jest.fn();
    await r(<Welcome onYes={onYes} onNo={jest.fn()} />);
    expect(screen.getByText(strings.onboarding.welcome.honest)).toBeTruthy();
    expect(screen.getByText(strings.onboarding.welcome.never3)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.onboarding.welcome.yes));
    expect(onYes).toHaveBeenCalled();
  });

  it('Settings: history length, receive echoes, delete my data', async () => {
    const onChange = jest.fn();
    const onDeleteData = jest.fn();
    await r(
      <SettingsView
        platform="android"
        value={DEFAULT_SETTINGS}
        privacyUrl={null}
        onChange={onChange}
        onMusicApps={jest.fn()}
        onClearHistory={jest.fn()}
        onDeleteData={onDeleteData}
        onPrivacy={jest.fn()}
        onLicences={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByLabelText(strings.settings.historyDays(7)));
    expect(onChange).toHaveBeenCalledWith({ historyDays: 7 });
    await fireEvent(screen.getByLabelText(strings.settings.receive), 'valueChange', false);
    expect(onChange).toHaveBeenCalledWith({ receiveReactions: false });
    await fireEvent.press(screen.getByLabelText(strings.settings.delete));
    expect(onDeleteData).toHaveBeenCalled();
  });
});

describe("Today's tape (design, owner 2026-12-12)", () => {
  const morning = [
    catchAt('a1', 72, { track: { title: 'Paper Lanterns', artist: 'Mireille Sato' } }),
    catchAt('a2', 54, { track: { title: 'Salt & Neon', artist: 'Ouma' } }),
    catchAt('a3', 28),
    catchAt('a4', 5, { track: { title: 'Slow Orbit', artist: 'Vera Lune' } }),
    catchAt('a5', 2, { track: { title: 'Kite Season', artist: 'Halden' } }),
    catchAt('yesterday', 24 * 60),
  ];

  it('the cassette label, four rows in order, the rest folded; share and erase', async () => {
    const onShare = jest.fn();
    const onErase = jest.fn();
    await r(<TapeScreen encounters={morning} now={NOW} onShare={onShare} onErase={onErase} />);
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText('WED 9 DEC · SIDE A · 70 MIN', hidden)).toBeTruthy();
    expect(screen.getByText('5 songs from 5 strangers', hidden)).toBeTruthy();
    expect(screen.getByLabelText('Side A, 70 minutes. 5 songs from 5 strangers')).toBeTruthy();
    expect(screen.getByText('A1')).toBeTruthy();
    expect(screen.getByText('Paper Lanterns')).toBeTruthy();
    expect(screen.getByText('A4')).toBeTruthy();
    expect(screen.queryByText('Kite Season')).toBeNull();
    expect(screen.getByText('+ 1 more on side A · side B starts at noon')).toBeTruthy();
    await fireEvent.press(screen.getByText('+ 1 more on side A · side B starts at noon'));
    expect(screen.getByText('Kite Season')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(strings.tape.share));
    expect(onShare).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText(strings.tape.erase));
    expect(onErase).toHaveBeenCalled();
  });

  it('a blank tape: no list, no share, no erase', async () => {
    await r(
      <TapeScreen
        encounters={[catchAt('yesterday', 24 * 60)]}
        now={NOW}
        onShare={jest.fn()}
        onErase={jest.fn()}
      />,
    );
    expect(screen.getByLabelText(strings.tape.blank)).toBeTruthy();
    expect(screen.getByText(strings.tape.emptyBody)).toBeTruthy();
    expect(screen.queryByLabelText(strings.tape.share)).toBeNull();
    expect(screen.queryByLabelText(strings.tape.erase)).toBeNull();
  });
});
