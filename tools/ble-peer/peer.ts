// The Mac as an Earshot phone over Bluetooth (docs/TEST_PHONE_MATRIX.md, "Testing with one phone").
// Runs the app's own Sharing/tick() and API client against the Mac's Bluetooth radio.
//
//   pnpm --filter @earshot/ble-peer start                         # backend on http://localhost:8080
//   EARSHOT_API_URL=http://192.168.1.99:8080 pnpm --filter @earshot/ble-peer start
import { RESOLVE_INTERVAL_MS } from '@earshot/protocol';
import { join } from 'node:path';
import { ApiClient } from '../../apps/mobile/src/api/client';
import type { KeyValueStore } from '../../apps/mobile/src/sharing/ports';
import { Sharing } from '../../apps/mobile/src/sharing/sharing';
import { MacRadio } from './macRadio';

const apiUrl = process.env.EARSHOT_API_URL ?? 'http://localhost:8080';
const t0 = Date.now();
const stamp = () => {
  const s = Math.round((Date.now() - t0) / 1000);
  return `${new Date().toLocaleTimeString()} +${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const say = (msg: string) => console.log(`${stamp()}  ${msg}`);

const memory = new Map<string, unknown>();
const store: KeyValueStore = {
  get: async <T>(k: string) => (memory.get(k) as T | undefined) ?? null,
  set: async (k, v) => void memory.set(k, v),
  delete: async (k) => void memory.delete(k),
};

let secret: string | null = null;
const api = new ApiClient({ baseUrl: apiUrl, getSecret: async () => secret });

const radio = new MacRadio(
  join(import.meta.dirname, 'radio', '.build', 'release', 'BlePeerRadio'),
  {
    onSighting: (s) => {
      say(`saw token ${s.token.slice(0, 8)}… via ${s.via} (rssi ${s.rssi})`);
      void sharing.tick();
    },
    onLog: (m) => say(`  ${m}`),
  },
);

const sharing = new Sharing({
  radio,
  api,
  // The Mac has no music reader: it shares the test track, like Diagnostics.
  nowPlaying: { getCurrent: async () => null, getAccess: async () => 'granted' },
  allowedSources: async () => null,
  store,
  clock: { now: () => Date.now() },
  strings: {
    notificationTitle: 'Earshot',
    notificationStop: 'Stop',
    channelName: 'Sharing status',
    notificationWaiting: 'Waiting for music',
    notificationSharing: (t) => `Sharing: ${t}`,
    notificationPause: 'Pause',
    notificationResume: 'Resume',
    notificationPaused: 'Paused',
  },
  onResolved: (c) => say(`CAUGHT "${c.track.title}" by ${c.track.artist}`),
});

async function main() {
  say(`backend ${apiUrl}`);
  const reg = await api.register('ios', 'mac-peer');
  secret = reg.secret;
  say('registered a fresh device (new tokens every run)');

  // Wait for Bluetooth to come up (first run: allow the macOS Bluetooth prompt).
  for (let i = 0; i < 60 && radio.getState().bluetooth !== 'on'; i++)
    await new Promise((r) => setTimeout(r, 500));
  if (radio.getState().bluetooth !== 'on') {
    say('Bluetooth is not on or not allowed. System Settings → Privacy & Security → Bluetooth.');
    process.exit(1);
  }

  await sharing.start(3, { requireMusicAccess: false });
  await sharing.setTestTrack({ title: 'Earshot test track', artist: 'Diagnostics (mac)' });
  // Let the radio process report its state (current token) before printing it.
  for (let i = 0; i < 20 && !radio.getState().currentToken; i++)
    await new Promise((r) => setTimeout(r, 250));
  const st = radio.getState();
  say(
    `sharing: advertising ${st.advertising || st.advertisingEnabled}, scanning ${st.scanning}, token ${st.currentToken ?? '…'}`,
  );
  say('place the iPhone nearby; catches print here as CAUGHT. Ctrl+C to stop.');

  setInterval(() => void sharing.tick(), RESOLVE_INTERVAL_MS);
  setInterval(() => {
    const s = radio.getState();
    const c = s.counters;
    say(
      `status: adv ${s.advertising} scan ${s.scanning} token ${s.currentToken?.slice(0, 8) ?? '–'}… ` +
        `reads ${c.readsServed ?? 0} hellos ${c.hellosReceived ?? 0} connects ${c.connectSuccesses ?? 0}/${c.connectAttempts ?? 0}`,
    );
  }, 60_000);
}

async function shutdown() {
  say('stopping');
  await sharing.stop().catch(() => undefined);
  if (secret) await api.deleteDevice().catch(() => undefined);
  radio.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

main().catch((e: unknown) => {
  say(`failed: ${(e as Error).message}`);
  radio.close();
  process.exit(1);
});
