import { create } from 'zustand';
import type { Encounter } from '../db/encounters';
import type { InboxItem } from '../db/inbox';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/settings';
import type { MusicAccess, NativeRadioState } from '../sharing/ports';
import { INITIAL_STATE, type SharingState } from '../sharing/sharing';
import type { WeekDay } from '../social/reach';

/** Everything the screens show, read from the stores (SPEC §1: Zustand for app state). */
export interface Snapshot {
  session: SharingState;
  radio: NativeRadioState | null;
  access: MusicAccess;
  settings: AppSettings;
  encounters: Encounter[];
  inbox: InboxItem[];
  week: WeekDay[];
  now: number;
}

export interface AppStore extends Snapshot {
  loaded: boolean;
  /** iPhone: closed from the switcher while sharing; shown until the next start. */
  forceQuit: boolean;
  /** Android: Nearby devices refused when the user tried to go on air. */
  permissionRefused: boolean;
  set(patch: Partial<AppStore>): void;
  load(read: () => Promise<Snapshot>): Promise<void>;
}

export const useApp = create<AppStore>((set) => ({
  session: INITIAL_STATE,
  radio: null,
  access: 'undetermined',
  settings: DEFAULT_SETTINGS,
  encounters: [],
  inbox: [],
  week: [],
  now: Date.now(),
  loaded: false,
  forceQuit: false,
  permissionRefused: false,
  set: (patch) => set(patch),
  load: async (read) => set({ ...(await read()), loaded: true }),
}));
