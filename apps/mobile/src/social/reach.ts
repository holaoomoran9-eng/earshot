import type { KeyValueStore } from '../sharing/ports';

const KEY = 'reach.daily';
const KEEP_DAYS = 14;

/** Local calendar day, `YYYY-MM-DD`. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface WeekDay {
  key: string;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  count: number | null;
  today: boolean;
  future: boolean;
}

/**
 * Daily reach totals kept on the phone for the Echoes week bars (owner decision 2026-12-09: no
 * API change). The inbox returns today's count; the last value seen for a day is that day's total.
 */
export class ReachHistory {
  constructor(private readonly store: KeyValueStore) {}

  private async all(): Promise<Record<string, number>> {
    return (await this.store.get<Record<string, number>>(KEY)) ?? {};
  }

  async record(now: number, reachedToday: number): Promise<void> {
    const all = await this.all();
    all[dayKey(now)] = reachedToday;
    const keep = Object.keys(all).sort().slice(-KEEP_DAYS);
    await this.store.set(KEY, Object.fromEntries(keep.map((k) => [k, all[k]!])));
  }

  /** The current week, Monday to Sunday. */
  async week(now: number): Promise<WeekDay[]> {
    const all = await this.all();
    const today = new Date(now);
    const weekday = (today.getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - weekday + i, 12);
      const key = dayKey(d.getTime());
      return {
        key,
        weekday: i,
        count: i > weekday ? null : (all[key] ?? 0),
        today: i === weekday,
        future: i > weekday,
      };
    });
  }

  async clear(): Promise<void> {
    await this.store.delete(KEY);
  }
}
