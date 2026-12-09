import { NativeModule, requireNativeModule } from 'expo';

/** Sent to native code on start. Every value comes from packages/protocol (SPEC §2 rule 7). */
export interface NativeRadioConfig {
  serviceUuid: string;
  tokenCharUuid: string;
  helloCharUuid: string;
  payloadVersion: number;
  payloadLength: number;
  minRssi: number;
  connectTimeoutMs: number;
  maxConnectsPerMinute: number;
  connectRetries: number;
  slotMs: number;
  sightingMaxAgeMs: number;
  scanRestartMs: number;
  tickIntervalMs: number;
  notificationTitle: string;
  notificationStop: string;
  channelName: string;
  /** Android ongoing notification while paused, and its Pause / Resume actions. */
  notificationPause: string;
  notificationResume: string;
  notificationPaused: string;
}

export interface NativeToken {
  token: string;
  /** Server time, ms. */
  validFrom: number;
  validTo: number;
}

export interface NativeSighting {
  token: string;
  /** Server time, ms. */
  seenAt: number;
  rssi: number;
}

export interface NativeRadioState {
  bluetooth: 'on' | 'off' | 'unauthorized' | 'unsupported' | 'unknown' | 'idle';
  permission: 'granted' | 'denied' | 'undetermined';
  sharing: boolean;
  /** Paused by the user: nothing is sent or received; the session timer goes on. */
  paused: boolean;
  sharingUntil: number | null;
  advertisingEnabled: boolean;
  advertising: boolean;
  scanning: boolean;
  canAdvertise: boolean;
  currentToken: string | null;
  slotsCovered: number;
  queueSize: number;
  serverOffsetMs: number;
  lastError: string | null;
  lastWakeAt?: number | null;
  counters: Record<string, number>;
}

type Events = {
  stateChange: (state: NativeRadioState) => void;
  sighting: (s: NativeSighting) => void;
  wake: (e: { reason: string }) => void;
};

declare class EarshotRadioNativeModule extends NativeModule<Events> {
  ping(): string;
  getState(): NativeRadioState;
  startSharing(
    config: NativeRadioConfig,
    sharingUntil: number | null,
    notificationText: string,
  ): void;
  stopSharing(): void;
  setTokens(tokens: NativeToken[], serverOffsetMs: number): void;
  setAdvertising(enabled: boolean, notificationText: string): void;
  setPaused(paused: boolean): void;
  /** A local notification (reactions). Android posts it on its own channel. No push. */
  notify(channelName: string, title: string, body: string): void;
  requestNotifications(): Promise<'granted' | 'denied'>;
  /** iPhone: a local notification at a device time (session end). No-op on Android. */
  scheduleNotification(id: string, atMs: number, title: string, body: string): void;
  cancelNotification(id: string): void;
  drainSightings(max: number): NativeSighting[];
  injectSighting(token: string, rssi: number): void;
  wipe(): void;
  consumeTerminatedWhileSharing(): boolean;
}

export default requireNativeModule<EarshotRadioNativeModule>('EarshotRadio');
