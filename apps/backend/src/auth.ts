import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { RATE_LIMITS } from '@earshot/protocol';
import type { Db } from './db/client.ts';
import { devices } from './db/schema.ts';
import { ApiError } from './errors.ts';
import type { Clock } from './clock.ts';
import { hashSecret } from './services/crypto.ts';
import type { RateLimiter } from './services/rateLimit.ts';

/** Resolves the calling device from `Authorization: Bearer <secret>`. */
export async function authenticate(db: Db, clock: Clock, req: FastifyRequest): Promise<string> {
  const header = req.headers.authorization;
  const match = header ? /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(header) : null;
  if (!match?.[1]) throw new ApiError('unauthorized', 'Missing or invalid device secret');
  const [row] = await db
    .update(devices)
    .set({ lastSeenAt: clock.now() })
    .where(eq(devices.secretHash, hashSecret(match[1])))
    .returning({ id: devices.id });
  if (!row) throw new ApiError('unauthorized', 'Missing or invalid device secret');
  return row.id;
}

export type RateLimitName = keyof typeof RATE_LIMITS;

export function enforceRateLimit(
  limiter: RateLimiter,
  clock: Clock,
  name: RateLimitName,
  subject: string,
  cost = 1,
): void {
  const r = limiter.consume(`${name}:${subject}`, RATE_LIMITS[name], clock.now().getTime(), cost);
  if (!r.ok) throw new ApiError('rate_limited', 'Too many requests', r.retryAfterSeconds);
}
