import { RESOLVE_INTERVAL_MS } from '@earshot/protocol';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { sharing } from './index';

/** App open, both platforms: tick every 30 seconds and when the app comes to the foreground. */
export function useTicker(): void {
  useEffect(() => {
    void sharing.tick();
    const timer = setInterval(() => void sharing.tick(), RESOLVE_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sharing.tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
}
