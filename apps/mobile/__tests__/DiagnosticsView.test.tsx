import { render, screen } from '@testing-library/react-native';
import { DiagnosticsView } from '../src/diagnostics/DiagnosticsView';
import { diagnosticsStrings } from '../src/diagnostics/strings';

describe('DiagnosticsView', () => {
  it('shows the ping answer of both native modules', async () => {
    await render(
      <DiagnosticsView
        radio={{ ping: () => 'pong:earshot-radio:android' }}
        nowPlaying={{ ping: () => 'pong:earshot-now-playing:android' }}
      />,
    );
    expect(screen.getByText('pong:earshot-radio:android')).toBeTruthy();
    expect(screen.getByText('pong:earshot-now-playing:android')).toBeTruthy();
  });

  it('reports a module that throws instead of crashing', async () => {
    await render(
      <DiagnosticsView
        radio={{
          ping: () => {
            throw new Error('missing');
          },
        }}
        nowPlaying={{ ping: () => 'ok' }}
      />,
    );
    expect(screen.getByText(`${diagnosticsStrings.unavailable}: missing`)).toBeTruthy();
  });
});
