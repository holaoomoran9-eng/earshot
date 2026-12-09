import { REACTION_NOTIFICATION_MIN_INTERVAL_MS, type InboxReaction } from '@earshot/protocol';
import type { KeyValueStore } from '../sharing/ports';

export interface NotifySink {
  notify(title: string, body: string): void;
}

interface State {
  lastAt: number | null;
  /** Reactions received since the last notification, still to announce. */
  waiting: number;
  lastTitle: string | null;
}

const KEY = 'notifier.reactions';

/**
 * Reactions notification (SPEC §9): at most one per 10 minutes, grouping the reactions received
 * since the last one. Nothing when the user switched reactions off (SPEC §7).
 */
export class ReactionNotifier {
  constructor(
    private readonly store: KeyValueStore,
    private readonly sink: NotifySink,
    private readonly text: {
      one: (title: string) => string;
      many: (n: number) => string;
      title: string;
    },
  ) {}

  async onReactions(reactions: InboxReaction[], now: number, enabled: boolean): Promise<void> {
    const s: State = (await this.store.get<State>(KEY)) ?? {
      lastAt: null,
      waiting: 0,
      lastTitle: null,
    };
    if (!enabled) {
      await this.store.set(KEY, { ...s, waiting: 0 });
      return;
    }
    const next: State = {
      ...s,
      waiting: s.waiting + reactions.length,
      lastTitle: reactions[0]?.track.title ?? s.lastTitle,
    };
    const due = next.lastAt === null || now - next.lastAt >= REACTION_NOTIFICATION_MIN_INTERVAL_MS;
    if (next.waiting > 0 && due) {
      this.sink.notify(
        this.text.title,
        next.waiting === 1 && next.lastTitle
          ? this.text.one(next.lastTitle)
          : this.text.many(next.waiting),
      );
      await this.store.set(KEY, { lastAt: now, waiting: 0, lastTitle: null });
      return;
    }
    await this.store.set(KEY, next);
  }
}
