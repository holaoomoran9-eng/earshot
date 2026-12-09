import type { EndpointDef } from './api.ts';

export interface ApiExample {
  request: { method: string; path: string; body?: unknown; query?: Record<string, string> };
  response: { status: number; body?: unknown };
}

/**
 * Checks one api-examples/<id>.json file against its endpoint definition. Throws on mismatch.
 * Shared by the protocol, backend and app tests (SPEC §7).
 */
export function checkExample(def: EndpointDef, example: ApiExample): void {
  if (example.request.method !== def.method || example.request.path !== def.path) {
    throw new Error(`${def.id}: example targets ${example.request.method} ${example.request.path}`);
  }
  if (example.response.status !== def.status) {
    throw new Error(`${def.id}: example status ${example.response.status}, expected ${def.status}`);
  }
  if (def.request) def.request.parse(example.request.body);
  else if (example.request.body !== undefined) throw new Error(`${def.id}: takes no body`);
  if (def.query) def.query.parse(example.request.query ?? {});
  if (def.response) def.response.parse(example.response.body);
  else if (example.response.body !== undefined) throw new Error(`${def.id}: returns no body`);
}
