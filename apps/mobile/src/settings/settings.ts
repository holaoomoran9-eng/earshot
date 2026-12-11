import { DEFAULT_SHARING_HOURS } from '@earshot/protocol';
import type { KeyValueStore } from '../sharing/ports';

/** History length choices in days (SPEC §8 encounters, default 30). */
export const HISTORY_DAYS = [7, 30, 90] as const;
export type HistoryDays = (typeof HISTORY_DAYS)[number];

export interface AppSettings {
  /** Auto-off default in hours; null = until turned off (SPEC §16: 3 h). */
  autoOffHours: number | null;
  historyDays: HistoryDays;
  /** Local only (SPEC §7): off means reactions are neither shown nor notified. */
  receiveReactions: boolean;
  /** Onboarding finished on this install. */
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoOffHours: DEFAULT_SHARING_HOURS,
  historyDays: 30,
  receiveReactions: true,
  onboarded: false,
};

const KEY = 'settings.app';

/** App settings in the SQLite settings table (SPEC §8). */
export class Settings {
  constructor(private readonly store: KeyValueStore) {}

  async get(): Promise<AppSettings> {
    return { ...DEFAULT_SETTINGS, ...(await this.store.get<Partial<AppSettings>>(KEY)) };
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    const next = { ...(await this.get()), ...patch };
    await this.store.set(KEY, next);
    return next;
  }
}
