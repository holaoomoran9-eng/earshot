import { SLOT_SECONDS } from '@earshot/protocol';

export const SLOT_MS = SLOT_SECONDS * 1000;

export function slotStart(t: Date): Date {
  return new Date(Math.floor(t.getTime() / SLOT_MS) * SLOT_MS);
}

/** UTC calendar day, YYYY-MM-DD. */
export function utcDay(t: Date): string {
  return t.toISOString().slice(0, 10);
}

export function addMs(t: Date, ms: number): Date {
  return new Date(t.getTime() + ms);
}
