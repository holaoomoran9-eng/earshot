// Two fake devices, end to end (SPEC §11): register, publish a play, resolve a token, react,
// read the inbox. Needs a running backend: `pnpm run dev`, then `pnpm run sim`.
import {
  InboxResponse,
  NowPlayingResponse,
  RegisterResponse,
  ResolveResponse,
  TokensResponse,
} from '@earshot/protocol';
import type { z } from 'zod';

const base = process.env.SIM_BASE_URL ?? 'http://localhost:8080';

async function api<S extends z.ZodType>(
  method: string,
  path: string,
  opts: { secret?: string; body?: unknown; schema?: S } = {},
): Promise<z.output<S>> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(opts.secret ? { authorization: `Bearer ${opts.secret}` } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return (opts.schema ? opts.schema.parse(JSON.parse(text)) : undefined) as z.output<S>;
}

function step(n: number, text: string): void {
  console.log(`${String(n).padStart(2)}. ${text}`);
}

try {
  await api('GET', '/v1/health');
  step(1, `backend is up at ${base}`);

  const reg = { appVersion: 'sim', ageConfirmed: true };
  const alice = await api('POST', '/v1/devices', {
    body: { platform: 'android', ...reg },
    schema: RegisterResponse,
  });
  const bob = await api('POST', '/v1/devices', {
    body: { platform: 'ios', ...reg },
    schema: RegisterResponse,
  });
  step(2, 'registered two devices: Alice (android) and Bob (ios)');

  const { tokens } = await api('POST', '/v1/tokens', {
    secret: alice.secret,
    schema: TokensResponse,
  });
  step(3, `Alice received ${tokens.length} tokens; current slot token ${tokens[0]?.token}`);

  const published = await api('PUT', '/v1/now-playing', {
    secret: alice.secret,
    body: { title: 'Teardrop', artist: 'Massive Attack', album: 'Mezzanine', durationMs: 330_000 },
    schema: NowPlayingResponse,
  });
  step(4, `Alice publishes "Teardrop" by Massive Attack → ${published.status}`);

  const seenAt = new Date().toISOString();
  const { results } = await api('POST', '/v1/encounters/resolve', {
    secret: bob.secret,
    body: { sightings: [{ token: tokens[0]!.token, seenAt }] },
    schema: ResolveResponse,
  });
  const result = results[0]!;
  if (result.status !== 'ok') throw new Error(`expected ok, got ${result.status}`);
  step(5, `Bob resolves Alice's token → "${result.track.title}" by ${result.track.artist}`);

  await api('POST', '/v1/reactions', {
    secret: bob.secret,
    body: { encounterRef: result.encounterRef, kind: 'fire' },
  });
  step(6, 'Bob reacts with "fire"');

  const inbox = await api('GET', '/v1/inbox', { secret: alice.secret, schema: InboxResponse });
  const r = inbox.reactions[0];
  if (!r) throw new Error('reaction not delivered');
  step(
    7,
    `Alice's inbox: "${r.kind}" on "${r.track.title}"; music reached ${inbox.reachedToday} person today`,
  );

  await api('DELETE', '/v1/devices/me', { secret: alice.secret });
  await api('DELETE', '/v1/devices/me', { secret: bob.secret });
  step(8, 'both simulated devices deleted their data');
  console.log('\nResolved track and delivered reaction: OK');
} catch (e) {
  console.error(`\nSimulation failed: ${(e as Error).message}`);
  process.exit(1);
}
