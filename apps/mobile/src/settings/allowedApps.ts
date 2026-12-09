import { ANDROID_MUSIC_APPS } from '@earshot/protocol';
import type { KeyValueStore } from '../sharing/ports';

const KEY = 'settings.allowedApps';

export const ALL_MUSIC_PACKAGES: readonly string[] = ANDROID_MUSIC_APPS.map((a) => a.package);

/** Where the allowlist choice is pushed so native code only follows these players. */
export interface AllowedAppsSink {
  setAllowedApps(packages: string[]): void;
}

/**
 * Android: which allowlisted music apps Earshot may read (SPEC §3 item 7, §6). Kept in the
 * SQLite settings (SPEC §8) and mirrored to the native module. Default: every app on the list.
 * Packages not on the allowlist are never accepted.
 */
export class AllowedApps {
  constructor(
    private readonly store: KeyValueStore,
    private readonly sink: AllowedAppsSink,
  ) {}

  async get(): Promise<string[]> {
    const saved = await this.store.get<string[]>(KEY);
    return saved === null
      ? [...ALL_MUSIC_PACKAGES]
      : saved.filter((p) => ALL_MUSIC_PACKAGES.includes(p));
  }

  async set(packages: string[]): Promise<void> {
    const clean = ALL_MUSIC_PACKAGES.filter((p) => packages.includes(p));
    await this.store.set(KEY, clean);
    this.sink.setAllowedApps(clean);
  }

  async toggle(pkg: string, on: boolean): Promise<string[]> {
    const now = new Set(await this.get());
    if (on) now.add(pkg);
    else now.delete(pkg);
    await this.set([...now]);
    return this.get();
  }

  /** Pushes the saved choice to native code (app start). */
  async sync(): Promise<void> {
    this.sink.setAllowedApps(await this.get());
  }
}
