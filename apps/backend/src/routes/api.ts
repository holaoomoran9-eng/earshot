import { eq } from 'drizzle-orm';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import {
  BlockRequest,
  InboxQuery,
  NowPlayingRequest,
  ReactionRequest,
  RegisterRequest,
  ReportRequest,
  ResolveRequest,
  attestationRequestData,
} from '@earshot/protocol';
import { authenticate, enforceRateLimit } from '../auth.ts';
import { dedupeKeys, devices } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { attestationUseKey } from '../services/attestation.ts';
import { dedupeKey, hashSecret, newDeviceSecret } from '../services/crypto.ts';
import { addMs } from '../services/time.ts';
import { endPlay, putPlay } from '../services/plays.ts';
import { resolveOne } from '../services/resolve.ts';
import { block, inbox, react, report, verifyRef } from '../services/social.ts';
import { issueTokens } from '../services/tokens.ts';

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) {
    const first = r.error.issues[0];
    const where = first?.path.length ? `${first.path.join('.')}: ` : '';
    throw new ApiError('invalid_request', `${where}${first?.message ?? 'Invalid request'}`);
  }
  return r.data;
}

/** How long a used attestation is remembered; beyond this a Play Integrity token is long stale. */
const ATTESTATION_USE_TTL_MS = 30 * 86_400_000;

export const apiRoutes: FastifyPluginAsync = async (app) => {
  const { db, clock, limiter, keys, catalog, attestation } = app.ctx;
  const auth = (req: FastifyRequest) => authenticate(db, clock, req);
  const now = () => clock.now();

  app.post('/devices', async (req, reply) => {
    // The IP address is used for this limit only and never stored (SPEC §7).
    enforceRateLimit(limiter, clock, 'registerPerIp', req.ip);
    const body = parse(RegisterRequest, req.body);
    // With ATTESTATION_REQUIRED off, an attestation sent by the app is ignored, never verified.
    let useKey: Buffer | null = null;
    if (attestation) {
      // 401: the request is well formed but does not prove a genuine app. Missing and invalid get
      // the same answer, so a client cannot learn which check failed.
      const rejected = new ApiError('unauthorized', 'Device attestation missing or invalid');
      if (!body.attestation) throw rejected;
      const data = attestationRequestData(body.platform, body.appVersion);
      if ((await attestation.verify(body.platform, body.attestation, data)) !== 'ok') {
        throw rejected;
      }
      useKey = dedupeKey(keys.dedupeKey, ...attestationUseKey(body.attestation));
    }
    const secret = newDeviceSecret();
    const t = now();
    await db.transaction(async (tx) => {
      if (useKey) {
        // Each attestation registers one install (SPEC §10 scraper and fake-install threats).
        const [fresh] = await tx
          .insert(dedupeKeys)
          .values({ key: useKey, expiresAt: addMs(t, ATTESTATION_USE_TTL_MS) })
          .onConflictDoNothing()
          .returning({ key: dedupeKeys.key });
        if (!fresh) throw new ApiError('unauthorized', 'Device attestation missing or invalid');
      }
      await tx.insert(devices).values({
        secretHash: hashSecret(secret),
        platform: body.platform,
        appVersion: body.appVersion,
        createdAt: t,
        lastSeenAt: t,
      });
    });
    return reply.status(201).send({ secret, serverTime: t.toISOString() });
  });

  app.delete('/devices/me', async (req, reply) => {
    const id = await auth(req);
    // Cascades to tokens, plays, reactions received, blocks and reach in one statement;
    // reports keep their text with the device columns set to null (SPEC §8).
    await db.delete(devices).where(eq(devices.id, id));
    return reply.status(204).send();
  });

  app.post('/tokens', async (req) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'tokens', id);
    const t = now();
    const tokens = await issueTokens(db, id, t);
    return {
      serverTime: t.toISOString(),
      tokens: tokens.map((k) => ({
        token: k.token,
        validFrom: k.validFrom.toISOString(),
        validTo: k.validTo.toISOString(),
      })),
    };
  });

  app.put('/now-playing', async (req) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'nowPlaying', id);
    const body = parse(NowPlayingRequest, req.body);
    return putPlay(db, catalog, id, body, now());
  });

  app.delete('/now-playing', async (req, reply) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'nowPlaying', id);
    await endPlay(db, id, now());
    return reply.status(204).send();
  });

  app.post('/encounters/resolve', async (req) => {
    const id = await auth(req);
    const body = parse(ResolveRequest, req.body);
    enforceRateLimit(limiter, clock, 'resolveCalls', id);
    enforceRateLimit(limiter, clock, 'resolveSightings', id, body.sightings.length);
    const t = now();
    const results = [];
    for (const s of body.sightings)
      results.push(await resolveOne(db, keys, id, s, t, catalog.mode));
    return { results };
  });

  app.post('/reactions', async (req, reply) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'reactions', id);
    const body = parse(ReactionRequest, req.body);
    const t = now();
    const ref = verifyRef(keys.encounterRefKey, body.encounterRef, id, t);
    await react(db, ref, body.encounterRef, body.kind, t);
    return reply.status(204).send();
  });

  app.get('/inbox', async (req) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'inbox', id);
    const q = parse(InboxQuery, req.query);
    return inbox(db, id, q.cursor, now());
  });

  app.post('/blocks', async (req, reply) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'blocks', id);
    const body = parse(BlockRequest, req.body);
    const t = now();
    await block(db, verifyRef(keys.encounterRefKey, body.encounterRef, id, t), t);
    return reply.status(204).send();
  });

  app.post('/reports', async (req, reply) => {
    const id = await auth(req);
    enforceRateLimit(limiter, clock, 'reports', id);
    const body = parse(ReportRequest, req.body);
    const t = now();
    await report(db, verifyRef(keys.encounterRefKey, body.encounterRef, id, t), body.reason, t);
    return reply.status(204).send();
  });
};
