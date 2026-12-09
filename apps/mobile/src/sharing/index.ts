import { RESOLVE_INTERVAL_MS } from '@earshot/protocol';
import { Platform } from 'react-native';
import EarshotNowPlaying from '../../modules/earshot-now-playing/src/EarshotNowPlayingModule';
import EarshotRadio from '../../modules/earshot-radio/src/EarshotRadioModule';
import { api } from '../api/device';
import { type Encounter, encounters } from '../db/encounters';
import { sqliteStore } from '../db/kv';
import { AllowedApps } from '../settings/allowedApps';
import { strings } from '../ui/strings';
import { Sharing, type TickReport } from './sharing';

const INBOX_KEY = 'diagnostics.inbox';

export const radio = EarshotRadio;
export const nowPlaying = EarshotNowPlaying;
export const allowedApps = new AllowedApps(sqliteStore, EarshotNowPlaying);

export const sharing = new Sharing({
  radio: EarshotRadio,
  api,
  nowPlaying: EarshotNowPlaying,
  // iPhone reads Apple Music only, through the system player: no package to filter on.
  allowedSources: async () => (Platform.OS === 'android' ? allowedApps.get() : null),
  store: sqliteStore,
  clock: { now: () => Date.now() },
  strings: strings.sharing,
  onResolved: (c) => encounters.add(c),
  onInbox: async (reactions, reachedToday) => {
    // M4 moves reactions to the inbox table and adds the notification.
    const prev = (await sqliteStore.get<{ reactions: unknown[] }>(INBOX_KEY))?.reactions ?? [];
    await sqliteStore.set(INBOX_KEY, {
      reactions: [...reactions, ...prev].slice(0, 30),
      reachedToday,
    });
  },
});

let early: ReturnType<typeof setTimeout> | null = null;

/**
 * Runs tick() and, when the state machine needs it before the 30-second timer (the 10-second
 * publish delay, a 2-second retry), schedules one earlier tick.
 */
export async function runTick(): Promise<TickReport> {
  const report = await sharing.tick();
  if (early) clearTimeout(early);
  early = null;
  if (report.nextDueAt !== null) {
    const wait = report.nextDueAt - Date.now();
    if (wait < RESOLVE_INTERVAL_MS) early = setTimeout(() => void runTick(), Math.max(wait, 250));
  }
  return report;
}

export async function recentEncounters(): Promise<Encounter[]> {
  return encounters.list();
}
