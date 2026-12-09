import {
  ErrorResponse,
  InboxResponse,
  NowPlayingResponse,
  type NowPlayingRequest,
  RegisterResponse,
  ResolveResponse,
  type Sighting,
  TokensResponse,
} from '@earshot/protocol';
import type { z } from 'zod';
import type { ApiPort, CallOptions } from '../sharing/ports';
import type { ReactionKind, ReportReason } from '@earshot/protocol';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiClientDeps {
  baseUrl: string;
  getSecret: () => Promise<string | null>;
  fetch?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 8_000;

/** Typed client for the Earshot API; every response is parsed with the shared schemas. */
export class ApiClient implements ApiPort {
  private readonly f: typeof fetch;
  constructor(private readonly d: ApiClientDeps) {
    this.f = d.fetch ?? fetch;
  }

  private async request<S extends z.ZodType>(
    method: string,
    path: string,
    opts: { body?: unknown; auth?: boolean; schema?: S; timeoutMs?: number } = {},
  ): Promise<z.output<S>> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (opts.auth !== false) {
      const secret = await this.d.getSecret();
      if (!secret) throw new ApiError(401, 'unauthorized', 'Not registered');
      headers.authorization = `Bearer ${secret}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const res = await this.f(`${this.d.baseUrl}${path}`, {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        const parsed = ErrorResponse.safeParse(text ? JSON.parse(text) : null);
        const e = parsed.success
          ? parsed.data.error
          : { code: 'server_error', message: `HTTP ${res.status}` };
        throw new ApiError(res.status, e.code, e.message);
      }
      return (opts.schema ? opts.schema.parse(JSON.parse(text)) : undefined) as z.output<S>;
    } finally {
      clearTimeout(timer);
    }
  }

  register(platform: 'android' | 'ios', appVersion: string) {
    return this.request('POST', '/v1/devices', {
      auth: false,
      body: { platform, appVersion, ageConfirmed: true },
      schema: RegisterResponse,
    });
  }

  deleteDevice(o?: CallOptions) {
    return this.request('DELETE', '/v1/devices/me', { timeoutMs: o?.timeoutMs }) as Promise<void>;
  }

  issueTokens(o?: CallOptions) {
    return this.request('POST', '/v1/tokens', { schema: TokensResponse, timeoutMs: o?.timeoutMs });
  }

  putNowPlaying(body: NowPlayingRequest, o?: CallOptions) {
    return this.request('PUT', '/v1/now-playing', {
      body,
      schema: NowPlayingResponse,
      timeoutMs: o?.timeoutMs,
    });
  }

  deleteNowPlaying(o?: CallOptions) {
    return this.request('DELETE', '/v1/now-playing', { timeoutMs: o?.timeoutMs }) as Promise<void>;
  }

  resolve(sightings: Sighting[], o?: CallOptions) {
    return this.request('POST', '/v1/encounters/resolve', {
      body: { sightings },
      schema: ResolveResponse,
      timeoutMs: o?.timeoutMs,
    });
  }

  inbox(cursor: string | null, o?: CallOptions) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return this.request('GET', `/v1/inbox${q}`, { schema: InboxResponse, timeoutMs: o?.timeoutMs });
  }

  react(encounterRef: string, kind: ReactionKind, o?: CallOptions) {
    return this.request('POST', '/v1/reactions', {
      body: { encounterRef, kind },
      timeoutMs: o?.timeoutMs,
    }) as Promise<void>;
  }

  block(encounterRef: string, o?: CallOptions) {
    return this.request('POST', '/v1/blocks', {
      body: { encounterRef },
      timeoutMs: o?.timeoutMs,
    }) as Promise<void>;
  }

  report(encounterRef: string, reason: ReportReason, o?: CallOptions) {
    return this.request('POST', '/v1/reports', {
      body: { encounterRef, reason },
      timeoutMs: o?.timeoutMs,
    }) as Promise<void>;
  }
}
