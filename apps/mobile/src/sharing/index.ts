import type { InboxReaction } from '@earshot/protocol';
import EarshotRadio from '../../modules/earshot-radio/src/EarshotRadioModule';
import { api } from '../api/device';
import { sqliteStore } from '../db/kv';
import { strings } from '../ui/strings';
import { type ResolvedCatch, Sharing } from './sharing';

const CATCHES_KEY = 'diagnostics.catches';
const INBOX_KEY = 'diagnostics.inbox';

/** M2 keeps the last resolved catches for Diagnostics; M3/M4 move them to the encounters table. */
async function rememberCatch(c: ResolvedCatch) {
  const list = (await sqliteStore.get<ResolvedCatch[]>(CATCHES_KEY)) ?? [];
  await sqliteStore.set(CATCHES_KEY, [c, ...list].slice(0, 30));
}

async function rememberInbox(reactions: InboxReaction[], reachedToday: number) {
  const prev = (await sqliteStore.get<{ reactions: InboxReaction[] }>(INBOX_KEY))?.reactions ?? [];
  await sqliteStore.set(INBOX_KEY, {
    reactions: [...reactions, ...prev].slice(0, 30),
    reachedToday,
  });
}

export const sharing = new Sharing({
  radio: EarshotRadio,
  api,
  store: sqliteStore,
  clock: { now: () => Date.now() },
  strings: strings.sharing,
  onResolved: rememberCatch,
  onInbox: rememberInbox,
});

export const radio = EarshotRadio;

export async function recentCatches(): Promise<ResolvedCatch[]> {
  return (await sqliteStore.get<ResolvedCatch[]>(CATCHES_KEY)) ?? [];
}
