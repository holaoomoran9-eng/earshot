import type { Pingable } from '../native';

export interface PingResult {
  ok: boolean;
  value: string;
}

export function safePing(module: Pingable): PingResult {
  try {
    return { ok: true, value: module.ping() };
  } catch (e) {
    return { ok: false, value: e instanceof Error ? e.message : String(e) };
  }
}
