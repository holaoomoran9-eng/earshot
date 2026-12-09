import { encounters, inbox, nowPlaying, radio, reach, settings, sharing } from '../sharing';
import { useApp } from './appStore';

/** Reloads the snapshot from the stores and native modules. */
export function refreshApp(): Promise<void> {
  return useApp.getState().load(async () => {
    const now = Date.now();
    const st = await settings.get();
    return {
      session: { ...(await sharing.state()) },
      radio: radio.getState(),
      access: await nowPlaying.getAccess(),
      settings: st,
      encounters: await encounters.list(),
      inbox: st.receiveReactions ? await inbox.list() : [],
      week: await reach.week(now),
      now,
    };
  });
}
