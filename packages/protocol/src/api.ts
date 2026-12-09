import { z } from 'zod';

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

/** GET /v1/health */
export const HealthResponse = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponse>;

// The other endpoint schemas are added in Milestone 1.
