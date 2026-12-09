/**
 * Rate limiting behind an interface (SPEC §7). The in-memory implementation is enough for one
 * backend instance. Keys may contain an IP address for registration; it lives in memory only.
 */
export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until the window resets, when !ok. */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string, rule: RateLimitRule, nowMs: number, cost?: number): RateLimitResult;
}

/** Fixed window per key, starting at the first request. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { start: number; used: number }>();

  consume(key: string, rule: RateLimitRule, nowMs: number, cost = 1): RateLimitResult {
    const windowMs = rule.windowSeconds * 1000;
    let w = this.windows.get(key);
    if (!w || nowMs >= w.start + windowMs) {
      w = { start: nowMs, used: 0 };
      this.windows.set(key, w);
      if (this.windows.size > 100_000) this.sweep(nowMs);
    }
    const retryAfterSeconds = Math.max(1, Math.ceil((w.start + windowMs - nowMs) / 1000));
    if (w.used + cost > rule.limit) return { ok: false, retryAfterSeconds };
    w.used += cost;
    return { ok: true, retryAfterSeconds: 0 };
  }

  private sweep(nowMs: number): void {
    // Drop windows older than a day; the longest rule is one day.
    for (const [k, w] of this.windows) if (nowMs - w.start > 86_400_000) this.windows.delete(k);
  }
}
