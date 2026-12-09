import type { EncounterStore } from '../db/encounters';
import type { InboxStore } from '../db/inbox';
import type { KeyValueStore } from '../sharing/ports';
import type { SocialApi } from './ports';

export interface DeleteDeps {
  api: Pick<SocialApi, 'deleteDevice'>;
  /** Stops sharing locally without network calls. */
  stopSharing(): Promise<void>;
  /** Native radio: forget the token table and the sightings queue. */
  wipeRadio(): void;
  /** Native now-playing settings (Android allowlist, access-asked flag). */
  wipeNowPlaying(): void;
  encounters: EncounterStore;
  inbox: InboxStore;
  /** Every key of the SQLite settings table. */
  settings: KeyValueStore & { clear(): Promise<void> };
  forgetSecret(): Promise<void>;
}

/**
 * "Delete my data" (SPEC §8, §10 rule 9): the backend deletes everything held about the device,
 * then every local store is wiped and the app returns to onboarding. If the backend call fails,
 * nothing local is wiped, so the user can try again (the secret is needed to authenticate).
 */
export async function deleteMyData(d: DeleteDeps): Promise<void> {
  await d.api.deleteDevice();
  await d.stopSharing();
  d.wipeRadio();
  d.wipeNowPlaying();
  await d.encounters.clear();
  await d.inbox.clear();
  await d.settings.clear();
  await d.forgetSecret();
}
