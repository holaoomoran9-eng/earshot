// Resolve latency load test (SPEC §3 target: p95 under 200 ms at 50 requests per second; §12 M6).
// Needs a running backend in passthrough mode and the database it uses:
//   pnpm run dev            (terminal 1)
//   pnpm run loadtest       (terminal 2; options: --rps 50 --duration 60 --publishers 100
//                            --sightings 1 --url http://localhost:8080)
//
// 1. Seeds fake devices straight into the database named by DATABASE_URL (apps/backend/.env):
//    registration is limited to 10 per hour per IP address (SPEC §7), far fewer than a load test
//    needs from one machine. Secrets are generated and hashed exactly as POST /v1/devices does.
// 2. Publishers get their tokens (POST /v1/tokens) and publish a play (PUT /v1/now-playing).
// 3. Observers send POST /v1/encounters/resolve at a fixed rate (open loop: a slow answer does not
//    delay the next request). Calls are spread over enough observers that none exceeds 90% of its
//    hourly limits (120 calls, 600 sightings). Each observer sees every publisher once before it
//    repeats one, so most answers are `ok` (the most expensive path) and the rest `duplicate`.
// 4. Prints p50, p95, p99 and max latency, the achieved rate and the errors, then deletes every
//    seeded device through DELETE /v1/devices/me. Exits 1 when the target is missed or calls fail.
import { availableParallelism, cpus, totalmem } from 'node:os';
import { parseArgs } from 'node:util';
import { RATE_LIMITS, type ResolveResponse, type TokensResponse } from '@earshot/protocol';
import { createDb } from '../src/db/client.ts';
import { devices } from '../src/db/schema.ts';
import { hashSecret, newDeviceSecret } from '../src/services/crypto.ts';

const P95_TARGET_MS = 200;
const BUDGET = 0.9;

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: process.env.LOADTEST_BASE_URL ?? 'http://localhost:8080' },
    rps: { type: 'string', default: '50' },
    duration: { type: 'string', default: '60' },
    publishers: { type: 'string', default: '100' },
    sightings: { type: 'string', default: '1' },
  },
});
const base = args.url;
const rps = Number(args.rps);
const durationS = Number(args.duration);
const publisherCount = Number(args.publishers);
const sightingsPerCall = Number(args.sightings);
const total = Math.round(rps * durationS);
for (const [name, v] of Object.entries({ rps, durationS, publisherCount, sightingsPerCall })) {
  if (!Number.isFinite(v) || v <= 0) throw new Error(`invalid --${name}`);
}

const callsPerObserver = Math.floor(
  Math.min(
    RATE_LIMITS.resolveCalls.limit * BUDGET,
    (RATE_LIMITS.resolveSightings.limit * BUDGET) / sightingsPerCall,
  ),
);
const observerCount = Math.ceil(total / callsPerObserver);

interface Device {
  secret: string;
}
interface Publisher extends Device {
  tokens: { token: string; from: number; to: number }[];
}

async function api(method: string, path: string, secret?: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(secret ? { authorization: `Bearer ${secret}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return text ? (JSON.parse(text) as unknown) : undefined;
}

/** Runs `fn` over `items` with at most `limit` in flight. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]!);
    }),
  );
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ms = (v: number) => `${v.toFixed(1)} ms`;

async function main(): Promise<number> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set (run pnpm run bootstrap)');
  await api('GET', '/v1/health');
  console.log(`backend is up at ${base}`);
  console.log(
    `plan: ${total} resolve calls at ${rps}/s for ${durationS} s, ${sightingsPerCall} sighting(s) each; ` +
      `${publisherCount} publishers, ${observerCount} observers (≤ ${callsPerObserver} calls each)`,
  );

  // 1. Seed devices.
  const { db, pool: pg } = createDb(databaseUrl);
  const now = new Date();
  const all: Device[] = Array.from({ length: publisherCount + observerCount }, () => ({
    secret: newDeviceSecret(),
  }));
  try {
    await db.insert(devices).values(
      all.map((d, i) => ({
        secretHash: hashSecret(d.secret),
        platform: i % 2 ? ('ios' as const) : ('android' as const),
        appVersion: 'loadtest',
        createdAt: now,
        lastSeenAt: now,
      })),
    );
  } finally {
    await pg.end();
  }
  const publishers: Publisher[] = all.slice(0, publisherCount).map((d) => ({ ...d, tokens: [] }));
  const observers = all.slice(publisherCount);
  console.log(`seeded ${all.length} devices`);

  try {
    // 2. Tokens and plays.
    await pool(publishers, 10, async (p) => {
      const t = (await api('POST', '/v1/tokens', p.secret)) as TokensResponse;
      p.tokens = t.tokens.map((k) => ({
        token: k.token,
        from: Date.parse(k.validFrom),
        to: Date.parse(k.validTo),
      }));
      await api('PUT', '/v1/now-playing', p.secret, {
        title: `Load test track ${publishers.indexOf(p)}`,
        artist: 'Earshot Load Test',
      });
    });
    console.log(`${publishers.length} publishers have tokens and a play`);

    // 3. Drive resolve at a fixed rate.
    const latencies: number[] = [];
    const statuses = new Map<string, number>();
    const results = new Map<string, number>();
    const count = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    let maxLagMs = 0;

    const one = async (i: number) => {
      const observer = observers[i % observerCount]!;
      const round = Math.floor(i / observerCount);
      const at = Date.now();
      const sightings = Array.from({ length: sightingsPerCall }, (_, k) => {
        const p =
          publishers[(round * sightingsPerCall + k + (i % observerCount)) % publisherCount]!;
        const tok = p.tokens.find((t) => t.from <= at && at < t.to) ?? p.tokens[0]!;
        return { token: tok.token, seenAt: new Date(at).toISOString() };
      });
      const t0 = performance.now();
      try {
        const res = await fetch(`${base}/v1/encounters/resolve`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${observer.secret}`,
          },
          body: JSON.stringify({ sightings }),
        });
        const text = await res.text();
        latencies.push(performance.now() - t0);
        count(statuses, String(res.status));
        if (res.ok) {
          for (const r of (JSON.parse(text) as ResolveResponse).results) count(results, r.status);
        }
      } catch (e) {
        count(statuses, `network error (${(e as Error).name})`);
      }
    };

    console.log(`driving POST /v1/encounters/resolve for ${durationS} s…`);
    const inFlight: Promise<void>[] = [];
    const start = performance.now();
    for (let i = 0; i < total; i++) {
      const due = start + (i * 1000) / rps;
      const wait = due - performance.now();
      if (wait > 0) await sleep(wait);
      maxLagMs = Math.max(maxLagMs, performance.now() - due);
      inFlight.push(one(i));
    }
    const sendSeconds = (performance.now() - start) / 1000;
    await Promise.all(inFlight);
    const allSeconds = (performance.now() - start) / 1000;

    // 4. Report.
    latencies.sort((a, b) => a - b);
    const ok200 = statuses.get('200') ?? 0;
    const errors = total - ok200;
    const p95 = percentile(latencies, 95);
    const cpu = cpus()[0]?.model ?? 'unknown CPU';
    console.log('\n--- result ---');
    console.log(
      `machine        ${cpu}, ${availableParallelism()} threads, ${Math.round(totalmem() / 2 ** 30)} GB, Node ${process.version}`,
    );
    console.log(
      `requests       ${total} sent in ${sendSeconds.toFixed(1)} s (all answered after ${allSeconds.toFixed(1)} s)`,
    );
    console.log(
      `rate achieved  ${(total / sendSeconds).toFixed(1)} requests/s sent, ${(ok200 / allSeconds).toFixed(1)} answered 200/s`,
    );
    console.log(`max send lag   ${ms(maxLagMs)}`);
    console.log(
      `latency        p50 ${ms(percentile(latencies, 50))}  p95 ${ms(p95)}  p99 ${ms(percentile(latencies, 99))}  max ${ms(latencies.at(-1) ?? NaN)}`,
    );
    console.log(`HTTP statuses  ${[...statuses].map(([k, v]) => `${k}: ${v}`).join(', ')}`);
    console.log(`results        ${[...results].map(([k, v]) => `${k}: ${v}`).join(', ')}`);
    console.log(`errors         ${errors}`);
    const pass = errors === 0 && p95 < P95_TARGET_MS;
    console.log(
      `target         p95 < ${P95_TARGET_MS} ms at ${rps}/s with no errors: ${pass ? 'PASS' : 'FAIL'}`,
    );
    return pass ? 0 : 1;
  } finally {
    // 5. Clean up through the API (cascades to tokens, plays, reach, dedupe rows expire).
    await pool(all, 10, async (d) => {
      await api('DELETE', '/v1/devices/me', d.secret).catch(() => undefined);
    });
    console.log(`deleted the ${all.length} seeded devices`);
  }
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(`\nLoad test failed: ${(e as Error).message}`);
  process.exitCode = 1;
}
