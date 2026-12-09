import type { FakeClock } from './clock.ts';

/** Timer source injected into background workers so tests can run them without sleeping. */
export interface Scheduler {
  schedule(fn: () => void | Promise<void>, delayMs: number): () => void;
}

export const systemScheduler: Scheduler = {
  schedule(fn, delayMs) {
    const t = setTimeout(() => void fn(), delayMs);
    t.unref();
    return () => clearTimeout(t);
  },
};

interface Pending {
  at: number;
  seq: number;
  fn: () => void | Promise<void>;
}

/**
 * Runs timers against a `FakeClock`. `advance(ms)` moves the clock to each due timer in order,
 * runs it and waits for the promise it returns, so a test sees the whole effect of the time step.
 */
export class FakeScheduler implements Scheduler {
  private timers: Pending[] = [];
  private seq = 0;

  constructor(private readonly clock: FakeClock) {}

  schedule(fn: () => void | Promise<void>, delayMs: number): () => void {
    const timer = { at: this.clock.now().getTime() + Math.max(0, delayMs), seq: this.seq++, fn };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((t) => t !== timer);
    };
  }

  get pending(): number {
    return this.timers.length;
  }

  async advance(ms: number): Promise<void> {
    const target = this.clock.now().getTime() + ms;
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = this.timers[0];
      if (!next || next.at > target) break;
      this.timers.shift();
      if (next.at > this.clock.now().getTime()) this.clock.set(next.at);
      await next.fn();
    }
    this.clock.set(target);
  }

  /** Runs timers until none is left, or throws after `limitMs` of fake time. */
  async runAll(limitMs = 24 * 3_600_000): Promise<void> {
    const end = this.clock.now().getTime() + limitMs;
    while (this.timers.length > 0) {
      const next = Math.min(...this.timers.map((t) => t.at));
      if (next > end) throw new Error('FakeScheduler.runAll: timers still pending');
      await this.advance(Math.max(0, next - this.clock.now().getTime()));
    }
  }
}
