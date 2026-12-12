/**
 * Composition root: wires the native modules, the API, the stores and the sharing logic.
 * Everything below src/sharing and src/social receives these as interfaces (SPEC §11).
 */
import { RESOLVE_INTERVAL_MS } from '@earshot/protocol';
import { Platform } from 'react-native';
import EarshotNowPlaying from '../../modules/earshot-now-playing/src/EarshotNowPlayingModule';
import EarshotRadio from '../../modules/earshot-radio/src/EarshotRadioModule';
import { api, forgetSecret } from '../api/device';
import { type Encounter, encounters } from '../db/encounters';
import { inbox } from '../db/inbox';
import { sqliteStore } from '../db/kv';
import { AllowedApps } from '../settings/allowedApps';
import { Settings } from '../settings/settings';
import { deleteMyData as deleteAll } from '../social/deleteMyData';
import { purgeLocalHistory } from '../social/history';
import { inSyncKey } from '../social/inSync';
import { ReactionNotifier } from '../social/notifier';
import { ReachHistory } from '../social/reach';
import { Social } from '../social/social';
import { strings } from '../ui/strings';
import { Sharing, type TickReport } from './sharing';

export const radio = EarshotRadio;
export const nowPlaying = EarshotNowPlaying;
export const allowedApps = new AllowedApps(sqliteStore, EarshotNowPlaying);
export const settings = new Settings(sqliteStore);
export const reach = new ReachHistory(sqliteStore);
export const social = new Social(api, encounters);
export { encounters, inbox };

const notifier = new ReactionNotifier(
  sqliteStore,
  { notify: (title, body) => EarshotRadio.notify(strings.echoes.channelName, title, body) },
  {
    title: strings.echoes.notifyTitle,
    one: strings.echoes.notifyOne,
    many: strings.echoes.notifyMany,
  },
);

/** In sync (design): a catch of the track this phone is publishing. Once per track per session. */
let inSyncShown: string[] = [];
export let pendingInSync: Encounter | null = null;
export function takeInSync(): Encounter | null {
  const e = pendingInSync;
  pendingInSync = null;
  return e;
}

export const sharing: Sharing = new Sharing({
  radio: EarshotRadio,
  api,
  nowPlaying: EarshotNowPlaying,
  // iPhone reads Apple Music only, through the system player: no package to filter on.
  allowedSources: async () => (Platform.OS === 'android' ? allowedApps.get() : null),
  store: sqliteStore,
  clock: { now: () => Date.now() },
  strings: strings.sharing,
  onResolved: async (c) => {
    await encounters.add(c);
    const published = (await sharing.state()).np.published;
    const key = inSyncKey(c.track, published?.track ?? null, inSyncShown);
    if (key) {
      inSyncShown = [...inSyncShown, key];
      pendingInSync = { ...c, reactionSent: null, hidden: false };
    }
  },
  onInbox: async (reactions, reachedToday) => {
    const now = Date.now();
    const st = await settings.get();
    await reach.record(now, reachedToday);
    // "Receive reactions" off: neither shown nor notified (SPEC §7).
    if (st.receiveReactions) await inbox.add(reactions);
    await notifier.onReactions(reactions, now, st.receiveReactions);
  },
});

/** Starts a session with the In sync memory cleared. */
const SESSION_END_ID = 'earshot.session-end';

/** Starts a session with the In sync memory cleared. */
export async function goOnAir(hours: number | null): Promise<void> {
  inSyncShown = [];
  await sharing.start(hours);
  // iPhone has no ongoing notification: tell the user when the session ends (SPEC §9).
  const s = await sharing.state();
  EarshotRadio.cancelNotification(SESSION_END_ID);
  if (s.active && s.sharingUntil !== null)
    EarshotRadio.scheduleNotification(
      SESSION_END_ID,
      s.sharingUntil - s.serverOffsetMs,
      strings.sharing.sessionEndedTitle,
      strings.sharing.sessionEndedBody,
    );
}

/** Stop from the app: the scheduled "session ended" notification is no longer needed. */
export async function stopSharing(): Promise<void> {
  EarshotRadio.cancelNotification(SESSION_END_ID);
  await sharing.stop();
}

let early: ReturnType<typeof setTimeout> | null = null;
let lastPurge = 0;

/**
 * Runs tick() and, when the state machine needs it before the 30-second timer (the 10-second
 * publish delay, a 2-second retry), schedules one earlier tick. Also applies local retention.
 */
export async function runTick(): Promise<TickReport> {
  const report = await sharing.tick();
  if (early) clearTimeout(early);
  early = null;
  if (report.nextDueAt !== null) {
    const wait = report.nextDueAt - Date.now();
    if (wait < RESOLVE_INTERVAL_MS) early = setTimeout(() => void runTick(), Math.max(wait, 250));
  }
  // Stopped for another reason (music access revoked): drop the pending end notification.
  if (report.steps.includes('cutoff') && !(await sharing.state()).active)
    EarshotRadio.cancelNotification(SESSION_END_ID);
  await purgeIfDue();
  return report;
}

export async function purgeIfDue(): Promise<void> {
  const now = Date.now();
  if (now - lastPurge < 3_600_000) return;
  lastPurge = now;
  await purgeLocalHistory({ encounters, inbox }, now, (await settings.get()).historyDays);
}

/** Today's tape: erase today's catches from this phone. Nothing is sent (design, tape). */
export async function eraseToday(now = Date.now()): Promise<void> {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  await encounters.deleteSince(d.getTime());
}

export async function clearHistory(): Promise<void> {
  await encounters.clear();
  await inbox.clear();
  await reach.clear();
}

/** Delete my data (SPEC §8): backend first, then every local store. */
export function deleteMyData(): Promise<void> {
  return deleteAll({
    api,
    stopSharing: () => sharing.reset(),
    wipeRadio: () => {
      EarshotRadio.cancelNotification(SESSION_END_ID);
      EarshotRadio.wipe();
    },
    wipeNowPlaying: () => EarshotNowPlaying.wipe(),
    encounters,
    inbox,
    settings: sqliteStore,
    forgetSecret,
  });
}
