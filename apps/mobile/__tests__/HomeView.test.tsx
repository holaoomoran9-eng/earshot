import { fireEvent, render, screen } from '@testing-library/react-native';
import { IDLE } from '../src/sharing/nowPlaying';
import { INITIAL_STATE, type SharingState } from '../src/sharing/sharing';
import { HomeView, type HomeViewProps } from '../src/ui/HomeView';
import { strings } from '../src/ui/strings';

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
const track = { title: 'Song A', artist: 'Band' };

function props(over: Partial<HomeViewProps> = {}): HomeViewProps {
  return {
    platform: 'android',
    session: { ...INITIAL_STATE },
    access: 'granted',
    forceQuit: false,
    permissionDenied: false,
    encounters: [],
    hours: 3,
    now: NOW,
    busy: false,
    onHours: jest.fn(),
    onStart: jest.fn(),
    onStop: jest.fn(),
    onRequestAccess: jest.fn(),
    onOpenSettings: jest.fn(),
    ...over,
  };
}

const active = (np: SharingState['np']): SharingState => ({
  ...INITIAL_STATE,
  active: true,
  sharingUntil: null,
  np,
});

describe('HomeView (M3)', () => {
  it('Android without music access: shows the disclosure before opening the settings page', async () => {
    const p = props({ access: 'undetermined' });
    await render(<HomeView {...p} />);
    expect(screen.getByText(strings.musicAccess.androidDisclosure)).toBeTruthy();
    fireEvent.press(screen.getByLabelText(strings.musicAccess.androidButton));
    expect(p.onRequestAccess).toHaveBeenCalled();
    expect(screen.getByLabelText(strings.home.start)).toBeDisabled();
  });

  it('iPhone with access denied: sends the user to Settings', async () => {
    const p = props({ platform: 'ios', access: 'denied' });
    await render(<HomeView {...p} />);
    expect(screen.getByText(strings.home.iphoneAppleMusic)).toBeTruthy();
    fireEvent.press(screen.getByLabelText(strings.musicAccess.openSettings));
    expect(p.onOpenSettings).toHaveBeenCalled();
  });

  it('shows the published track, then the reason a track is not shared', async () => {
    const published = active({
      ...IDLE,
      published: { track, status: 'shared', refreshedAt: NOW, pausedAt: null },
    });
    const { rerender } = await render(<HomeView {...props({ session: published })} />);
    expect(screen.getByText(`${strings.home.nowSharing}: Song A — Band`)).toBeTruthy();
    await rerender(
      <HomeView
        {...props({
          session: active({ ...IDLE, notShared: { track, reason: 'not_in_catalogue' } }),
        })}
      />,
    );
    expect(screen.getByText(strings.home.notShared('not_in_catalogue'))).toBeTruthy();
  });

  it('says why sharing stopped when music access was revoked', async () => {
    await render(
      <HomeView {...props({ session: { ...INITIAL_STATE, stopReason: 'music_access' } })} />,
    );
    expect(screen.getByText(strings.home.stoppedMusicAccess)).toBeTruthy();
  });

  it('lists resolved encounters, newest first as given', async () => {
    await render(
      <HomeView
        {...props({
          encounters: [
            {
              encounterRef: 'r2',
              track,
              seenAt: NOW - 5 * 60_000,
              reactionSent: null,
              hidden: false,
            },
            {
              encounterRef: 'r1',
              track: { title: 'Song B', artist: 'Other', album: 'LP' },
              seenAt: NOW - 3 * 3_600_000,
              reactionSent: null,
              hidden: false,
            },
          ],
        })}
      />,
    );
    expect(screen.getByText('Song A')).toBeTruthy();
    expect(screen.getByText('5 min ago')).toBeTruthy();
    expect(screen.getByText('Other · LP')).toBeTruthy();
    expect(screen.getByText('3 h ago')).toBeTruthy();
  });
});
