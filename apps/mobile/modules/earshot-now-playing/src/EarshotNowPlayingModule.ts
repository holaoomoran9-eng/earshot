import { NativeModule, requireNativeModule } from 'expo';

export type MusicAccess = 'granted' | 'denied' | 'undetermined';

/** One reading of the current track (SPEC §6). Mirrors `NowPlayingReading` in src/sharing. */
export interface NativeNowPlaying {
  title: string | null;
  artist: string | null;
  album: string | null;
  durationMs: number | null;
  positionMs: number | null;
  isPlaying: boolean;
  isAdvertisement: boolean;
  /** Android package of the player; null on iPhone. Stays on the phone. */
  source: string | null;
}

type Events = {
  /** The track or the playback state changed while the app process runs. */
  change: (e: Record<string, never>) => void;
};

declare class EarshotNowPlayingNativeModule extends NativeModule<Events> {
  /** Health check used by the Diagnostics screen (M0). */
  ping(): string;
  getCurrent(): Promise<NativeNowPlaying | null>;
  getAccess(): Promise<MusicAccess>;
  /** Android: opens the notification-access page (show the disclosure first). iPhone: prompts. */
  requestAccess(): Promise<MusicAccess>;
  /** Opens the system page where access is granted or revoked. */
  openSettings(): Promise<void>;
  /** Android only: the packages Earshot may read. Empty on iPhone. */
  getAllowedApps(): string[];
  setAllowedApps(packages: string[]): void;
  /** Android only: which of these packages are installed. Empty on iPhone. */
  getInstalledApps(packages: string[]): string[];
  /** Delete my data: forget the allowlist and the access-asked flag kept natively. */
  wipe(): void;
}

export default requireNativeModule<EarshotNowPlayingNativeModule>('EarshotNowPlaying');
