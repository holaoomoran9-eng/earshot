import { z } from 'zod';
import {
  MAX_SIGHTINGS_PER_RESOLVE,
  MAX_TRACK_DURATION_MS,
  MIN_TRACK_DURATION_MS,
  PLATFORMS,
  REACTION_KINDS,
  REPORT_REASONS,
  TOKEN_HEX_LENGTH,
  TRACK_TEXT_MAX,
} from './constants.ts';

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** Error envelope shared by every endpoint (SPEC §7). */
export const ErrorCode = z.enum([
  'invalid_request',
  'unauthorized',
  'not_found',
  'rate_limited',
  'server_error',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ErrorResponse = z.object({
  error: z.object({ code: ErrorCode, message: z.string() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/**
 * Cleans text typed by a client (SPEC §7): Unicode NFC, control characters removed, trimmed.
 * Applied before length checks so "  " or "\u0000" never count as a title.
 */
export function cleanTrackText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\p{Cc}/gu, '')
    .trim();
}

const trackText = (max: number, min: number) =>
  z
    .string()
    .max(4 * max)
    .transform(cleanTrackText)
    .pipe(z.string().min(min).max(max));

const IsoTime = z.iso.datetime({ offset: false });
export const TokenHex = z
  .string()
  .regex(
    new RegExp(`^[0-9a-f]{${TOKEN_HEX_LENGTH}}$`),
    'token must be 20 lowercase hex characters',
  );
export const EncounterRef = z
  .string()
  .min(1)
  .max(2048)
  .regex(/^[A-Za-z0-9_-]+$/, 'encounterRef must be base64url');

export const Platform = z.enum(PLATFORMS);
export const ReactionKind = z.enum(REACTION_KINDS);
export const ReportReason = z.enum(REPORT_REASONS);

/** Track as shown to another user: catalogue text in production (SPEC §7). */
export const Track = z.object({
  title: z.string(),
  artist: z.string(),
  album: z.string().optional(),
  artworkUrl: z.url().optional(),
});
export type Track = z.infer<typeof Track>;

export const NoBody = z.undefined();

// ---------------------------------------------------------------------------
// Endpoints (SPEC §7)
// ---------------------------------------------------------------------------

/**
 * Device attestation sent with a registration (SPEC §10, M6). Required only when the backend runs
 * with `ATTESTATION_REQUIRED=true`; optional in the schema so clients without it still validate.
 * - `play_integrity` (Android): `token` is the Play Integrity token from a standard request whose
 *   `requestHash` is the lowercase hex SHA-256 of `attestationRequestData(...)`.
 * - `app_attest` (iPhone): `token` is the base64 attestation object from
 *   `DCAppAttestService.attestKey`, with `clientDataHash` = SHA-256 of `attestationRequestData(...)`;
 *   `keyId` is the base64 key identifier from `generateKey`. Each key registers one install.
 */
export const AttestationKind = z.enum(['play_integrity', 'app_attest']);
export const Attestation = z.object({
  kind: AttestationKind,
  token: z.string().min(1).max(16_384),
  keyId: z.string().min(1).max(256).optional(),
});
export type Attestation = z.infer<typeof Attestation>;

/** The text an attestation is bound to; the app hashes it with SHA-256 (see `Attestation`). */
export function attestationRequestData(
  platform: z.infer<typeof Platform>,
  appVersion: string,
): string {
  return `earshot-register-v1:${platform}:${appVersion}`;
}

/** POST /v1/devices */
export const RegisterRequest = z.object({
  platform: Platform,
  appVersion: z.string().min(1).max(32),
  ageConfirmed: z.literal(true),
  attestation: Attestation.optional(),
});
export const RegisterResponse = z.object({ secret: z.string(), serverTime: IsoTime });

/** POST /v1/tokens */
export const BeaconToken = z.object({ token: TokenHex, validFrom: IsoTime, validTo: IsoTime });
export const TokensResponse = z.object({ serverTime: IsoTime, tokens: z.array(BeaconToken) });

/** PUT /v1/now-playing */
export const NowPlayingRequest = z.object({
  title: trackText(TRACK_TEXT_MAX, 1),
  artist: trackText(TRACK_TEXT_MAX, 1),
  album: trackText(TRACK_TEXT_MAX, 0)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  durationMs: z.number().int().min(MIN_TRACK_DURATION_MS).max(MAX_TRACK_DURATION_MS).optional(),
});
export const ShareStatus = z.enum(['shared', 'pending', 'not_shared']);
export const NotSharedReason = z.enum(['not_in_catalogue', 'catalogue_busy']);
export const NowPlayingResponse = z.object({
  status: ShareStatus,
  reason: NotSharedReason.optional(),
});

/** POST /v1/encounters/resolve */
export const Sighting = z.object({ token: TokenHex, seenAt: IsoTime });
export const ResolveRequest = z.object({
  sightings: z.array(Sighting).min(1).max(MAX_SIGHTINGS_PER_RESOLVE),
});
export const ResolveResult = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), encounterRef: EncounterRef, track: Track }),
  z.object({ status: z.literal('none') }),
  z.object({ status: z.literal('expired') }),
  z.object({ status: z.literal('duplicate') }),
  z.object({ status: z.literal('pending') }),
]);
export type ResolveResult = z.infer<typeof ResolveResult>;
export const ResolveResponse = z.object({ results: z.array(ResolveResult) });

/** POST /v1/reactions */
export const ReactionRequest = z.object({ encounterRef: EncounterRef, kind: ReactionKind });

/** GET /v1/inbox?cursor= */
export const InboxQuery = z.object({ cursor: z.uuid().optional() });
export const InboxReaction = z.object({
  id: z.uuid(),
  kind: ReactionKind,
  track: z.object({ title: z.string(), artist: z.string() }),
  at: IsoTime,
});
export const InboxResponse = z.object({
  reactions: z.array(InboxReaction),
  reachedToday: z.number().int().min(0),
  cursor: z.uuid().nullable(),
});

/** POST /v1/blocks */
export const BlockRequest = z.object({ encounterRef: EncounterRef });

/** POST /v1/reports */
export const ReportRequest = z.object({ encounterRef: EncounterRef, reason: ReportReason });

/** GET /v1/health */
export const HealthResponse = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponse>;

// ---------------------------------------------------------------------------
// Registry: the single list of endpoints, used for routing checks, examples and OpenAPI.
// ---------------------------------------------------------------------------

export interface EndpointDef {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  auth: boolean;
  summary: string;
  request?: z.ZodType;
  query?: z.ZodType;
  response?: z.ZodType;
  status: number;
}

export const endpoints = [
  {
    id: 'registerDevice',
    method: 'POST',
    path: '/v1/devices',
    auth: false,
    summary: 'Register an install',
    request: RegisterRequest,
    response: RegisterResponse,
    status: 201,
  },
  {
    id: 'deleteDevice',
    method: 'DELETE',
    path: '/v1/devices/me',
    auth: true,
    summary: 'Delete everything held about this device',
    status: 204,
  },
  {
    id: 'issueTokens',
    method: 'POST',
    path: '/v1/tokens',
    auth: true,
    summary: 'Issue tokens for the next 96 slots',
    response: TokensResponse,
    status: 200,
  },
  {
    id: 'putNowPlaying',
    method: 'PUT',
    path: '/v1/now-playing',
    auth: true,
    summary: 'Publish, replace or refresh the current play',
    request: NowPlayingRequest,
    response: NowPlayingResponse,
    status: 200,
  },
  {
    id: 'deleteNowPlaying',
    method: 'DELETE',
    path: '/v1/now-playing',
    auth: true,
    summary: 'End the current play',
    status: 204,
  },
  {
    id: 'resolveEncounters',
    method: 'POST',
    path: '/v1/encounters/resolve',
    auth: true,
    summary: 'Turn sightings into tracks',
    request: ResolveRequest,
    response: ResolveResponse,
    status: 200,
  },
  {
    id: 'createReaction',
    method: 'POST',
    path: '/v1/reactions',
    auth: true,
    summary: 'React to an encounter',
    request: ReactionRequest,
    status: 204,
  },
  {
    id: 'getInbox',
    method: 'GET',
    path: '/v1/inbox',
    auth: true,
    summary: "Reactions received and today's reach",
    query: InboxQuery,
    response: InboxResponse,
    status: 200,
  },
  {
    id: 'createBlock',
    method: 'POST',
    path: '/v1/blocks',
    auth: true,
    summary: 'Block the person behind an encounter',
    request: BlockRequest,
    status: 204,
  },
  {
    id: 'createReport',
    method: 'POST',
    path: '/v1/reports',
    auth: true,
    summary: 'Report an encounter',
    request: ReportRequest,
    status: 204,
  },
  {
    id: 'health',
    method: 'GET',
    path: '/v1/health',
    auth: false,
    summary: 'Liveness',
    response: HealthResponse,
    status: 200,
  },
] as const satisfies readonly EndpointDef[];

export type EndpointId = (typeof endpoints)[number]['id'];

// Inferred types, so clients need no direct zod import.
export type RegisterRequest = z.input<typeof RegisterRequest>;
export type RegisterResponse = z.infer<typeof RegisterResponse>;
export type TokensResponse = z.infer<typeof TokensResponse>;
export type NowPlayingRequest = z.input<typeof NowPlayingRequest>;
export type NowPlayingResponse = z.infer<typeof NowPlayingResponse>;
export type Sighting = z.infer<typeof Sighting>;
export type ResolveResponse = z.infer<typeof ResolveResponse>;
export type InboxReaction = z.infer<typeof InboxReaction>;
export type InboxResponse = z.infer<typeof InboxResponse>;
export type ReactionKind = z.infer<typeof ReactionKind>;
export type ReportReason = z.infer<typeof ReportReason>;
