import { RESOLVE_INTERVAL_MS } from '@earshot/protocol';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { runTick } from './index';

/** App open, both platforms: tick every 30 seconds and when the app comes to the foreground. */
export function useTicker(): void {
  useEffect(() => {
    void runTick();
    const timer = setInterval(() => void runTick(), RESOLVE_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void runTick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
}
