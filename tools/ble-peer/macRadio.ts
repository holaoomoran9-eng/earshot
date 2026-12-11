import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type {
  NativeRadioConfig,
  NativeRadioState,
  NativeSighting,
  NativeToken,
  RadioPort,
} from '../../apps/mobile/src/sharing/ports';

export interface RadioEvents {
  onSighting(s: NativeSighting & { via: string }): void;
  onLog(msg: string): void;
}

/**
 * RadioPort backed by the Swift program in ./radio, so the app's own Sharing/tick() code drives a
 * real Bluetooth radio on the Mac. Same interface the phone's native module implements.
 */
export class MacRadio implements RadioPort {
  private readonly child: ChildProcessWithoutNullStreams;
  private queue: NativeSighting[] = [];
  private seen = new Set<string>();
  private own = new Set<string>();
  private state: NativeRadioState = {
    bluetooth: 'unknown',
    permission: 'granted',
    sharing: false,
    paused: false,
    sharingUntil: null,
    advertisingEnabled: false,
    advertising: false,
    scanning: false,
    canAdvertise: true,
    currentToken: null,
    slotsCovered: 0,
    queueSize: 0,
    serverOffsetMs: 0,
    lastError: null,
    counters: {},
  };

  constructor(
    binary: string,
    private readonly events: RadioEvents,
  ) {
    this.child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    createInterface({ input: this.child.stdout }).on('line', (line) => this.onLine(line));
    createInterface({ input: this.child.stderr }).on('line', (line) =>
      events.onLog(`radio: ${line}`),
    );
    this.child.on('exit', (code) => events.onLog(`radio exited (${code})`));
  }

  private send(obj: Record<string, unknown>) {
    this.child.stdin.write(`${JSON.stringify(obj)}\n`);
  }

  private onLine(line: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return this.events.onLog(`radio: ${line}`);
    }
    if (msg.event === 'log') this.events.onLog(String(msg.msg));
    if (msg.event === 'state') {
      this.state = {
        ...this.state,
        bluetooth: msg.bluetooth as NativeRadioState['bluetooth'],
        sharing: msg.sharing as boolean,
        advertising: msg.advertising as boolean,
        scanning: msg.scanning as boolean,
        currentToken: (msg.currentToken as string | undefined) ?? null,
        slotsCovered: msg.slotsCovered as number,
        counters: msg.counters as Record<string, number>,
      };
    }
    if (msg.event === 'sighting') {
      const s = {
        token: String(msg.token),
        seenAt: Number(msg.seenAt),
        rssi: Number(msg.rssi),
        via: String(msg.via),
      };
      // One sighting per token, never our own (same rules as the phone's native queue).
      if (this.own.has(s.token) || this.seen.has(s.token)) return;
      this.seen.add(s.token);
      this.queue.push(s);
      this.events.onSighting(s);
    }
  }

  getState(): NativeRadioState {
    return { ...this.state, queueSize: this.queue.length };
  }
  startSharing(config: NativeRadioConfig, sharingUntil: number | null) {
    this.send({ cmd: 'config', ...config });
    this.send({ cmd: 'start', sharingUntil });
    this.state = { ...this.state, sharing: true, sharingUntil };
  }
  stopSharing() {
    this.send({ cmd: 'stop' });
    this.state = { ...this.state, sharing: false, advertising: false, advertisingEnabled: false };
  }
  setTokens(tokens: NativeToken[], serverOffsetMs: number) {
    tokens.forEach((t) => this.own.add(t.token));
    this.send({ cmd: 'tokens', tokens, offsetMs: serverOffsetMs });
    const now = Date.now() + serverOffsetMs;
    this.state = {
      ...this.state,
      slotsCovered: tokens.filter((t) => t.validTo > now).length,
      serverOffsetMs,
    };
  }
  /** The Mac peer has no pause: sharing stays on until stopped. */
  setPaused(_paused: boolean) {}

  setAdvertising(enabled: boolean) {
    this.send({ cmd: 'advertise', enabled });
    this.state = { ...this.state, advertisingEnabled: enabled };
  }
  drainSightings(max: number): NativeSighting[] {
    return this.queue.splice(0, max);
  }
  close() {
    this.child.stdin.end();
    this.child.kill();
  }
}
