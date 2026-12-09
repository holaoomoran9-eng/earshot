import Fastify, { type FastifyInstance } from 'fastify';
import type { ErrorResponse } from '@earshot/protocol';
import type { Config } from './config.ts';
import { type Clock, systemClock } from './clock.ts';
import { ApiError } from './errors.ts';
import { healthRoutes } from './routes/health.ts';

export interface AppDeps {
  config: Config;
  clock?: Clock;
}

export async function buildApp({ config, clock = systemClock }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    // Privacy rule (SPEC §8): logs never contain bodies, tokens, secrets or IP addresses.
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            serializers: {
              req: (req) => ({ method: req.method, url: req.routeOptions?.url ?? 'unknown' }),
              res: (res) => ({ statusCode: res.statusCode }),
            },
          },
    trustProxy: config.NODE_ENV === 'production',
  });

  app.decorate('clock', clock);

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
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    clock: Clock;
  }
}
