import Fastify, { type FastifyInstance } from 'fastify';
import type { ErrorResponse } from '@earshot/protocol';
import type { Config } from './config.ts';
import { type Clock, systemClock } from './clock.ts';
import type { Db } from './db/client.ts';
import { ApiError } from './errors.ts';
import { apiRoutes } from './routes/api.ts';
import { healthRoutes } from './routes/health.ts';
import { type Catalog, PassthroughCatalog } from './services/catalog.ts';
import { MemoryRateLimiter, type RateLimiter } from './services/rateLimit.ts';
import type { ResolveKeys } from './services/resolve.ts';

export interface AppDeps {
  config: Config;
  db: Db;
  clock?: Clock;
  limiter?: RateLimiter;
  catalog?: Catalog;
  /** Test hook: send logs to this stream even when NODE_ENV is test. */
  logStream?: NodeJS.WritableStream;
}

export interface AppContext {
  db: Db;
  clock: Clock;
  limiter: RateLimiter;
  keys: ResolveKeys;
  catalog: Catalog;
}

function catalogFor(config: Config): Catalog {
  if (config.CATALOG_MODE === 'passthrough') return new PassthroughCatalog();
  throw new Error('CATALOG_MODE=musicbrainz is implemented in Milestone 5');
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const app = Fastify({
    // Privacy rule (SPEC §8): logs never contain bodies, tokens, secrets or IP addresses.
    logger:
      config.NODE_ENV === 'test' && !deps.logStream
        ? false
        : {
            ...(deps.logStream ? { stream: deps.logStream } : {}),
            serializers: {
              req: (req) => ({ method: req.method, url: req.routeOptions?.url ?? 'unknown' }),
              res: (res) => ({ statusCode: res.statusCode }),
            },
          },
    trustProxy: config.NODE_ENV === 'production',
    bodyLimit: 64 * 1024,
  });

  const ctx: AppContext = {
    db: deps.db,
    clock: deps.clock ?? systemClock,
    limiter: deps.limiter ?? new MemoryRateLimiter(),
    keys: {
      encounterRefKey: Buffer.from(config.ENCOUNTER_REF_KEY, 'base64'),
      dedupeKey: Buffer.from(config.DEDUPE_KEY, 'base64'),
    },
    catalog: deps.catalog ?? catalogFor(config),
  };
  app.decorate('ctx', ctx);

  app.setErrorHandler((err, _req, reply) => {
    let body: ErrorResponse;
    if (err instanceof ApiError) {
      if (err.retryAfterSeconds !== undefined) reply.header('Retry-After', err.retryAfterSeconds);
      body = { error: { code: err.code, message: err.message } };
      return reply.status(err.status).send(body);
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      body = { error: { code: 'invalid_request', message: 'Invalid request' } };
      return reply.status(400).send(body);
    }
    app.log.error({ errName: (err as Error).name }, 'unhandled error');
    body = { error: { code: 'server_error', message: 'Internal error' } };
    return reply.status(500).send(body);
  });

  app.setNotFoundHandler((_req, reply) => {
    const body: ErrorResponse = { error: { code: 'not_found', message: 'Not found' } };
    return reply.status(404).send(body);
  });

  await app.register(healthRoutes, { prefix: '/v1' });
  await app.register(apiRoutes, { prefix: '/v1' });
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    ctx: AppContext;
  }
}
