import { z } from 'zod';

const base64Key = z
  .string()
  .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 random bytes in base64');

/** SPEC §7 rule 4: `Earshot/<version> ( <contact> )`. */
const MB_USER_AGENT_FORM = /^Earshot\/\S+ \( \S.* \)$/;

/** Apple App ID: a 10-character Team ID, a dot, then the bundle id. */
const APP_ID_FORM = /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/;

export interface ServiceAccount {
  client_email: string;
  private_key: string;
}

/** Decodes PLAY_INTEGRITY_SERVICE_ACCOUNT; null when it is not a usable key. */
export function parseServiceAccount(base64: string): ServiceAccount | null {
  try {
    const v = JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as Partial<ServiceAccount>;
    if (typeof v.client_email !== 'string' || typeof v.private_key !== 'string') return null;
    return { client_email: v.client_email, private_key: v.private_key };
  } catch {
    return null;
  }
}

export const ConfigSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().int().min(1).max(65535).default(8080),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    ENCOUNTER_REF_KEY: base64Key,
    DEDUPE_KEY: base64Key,
    CATALOG_MODE: z.enum(['passthrough', 'musicbrainz']),
    MB_USER_AGENT: z.string().optional(),
    /** SPEC §12 M6: registration must carry a valid device attestation. Off by default. */
    ATTESTATION_REQUIRED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    /** Android application id checked in Play Integrity verdicts, e.g. `app.earshot`. */
    PLAY_INTEGRITY_PACKAGE_NAME: z.string().optional(),
    /** Google Cloud service-account key (the JSON file) encoded in base64. A secret. */
    PLAY_INTEGRITY_SERVICE_ACCOUNT: z.string().optional(),
    /** `<Team ID>.<bundle id>`, the App ID that App Attest binds keys to. */
    APP_ATTEST_APP_ID: z.string().optional(),
    /** `production` for TestFlight and App Store builds, `development` for Xcode builds. */
    APP_ATTEST_ENVIRONMENT: z.enum(['production', 'development']).default('production'),
  })
  .superRefine((c, ctx) => {
    if (c.CATALOG_MODE === 'passthrough' && c.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['CATALOG_MODE'],
        message: 'passthrough mode is not allowed when NODE_ENV is production',
      });
    }
    if (c.CATALOG_MODE === 'musicbrainz' && !c.MB_USER_AGENT) {
      ctx.addIssue({
        code: 'custom',
        path: ['MB_USER_AGENT'],
        message: 'MB_USER_AGENT is required in musicbrainz mode',
      });
    } else if (c.MB_USER_AGENT && !MB_USER_AGENT_FORM.test(c.MB_USER_AGENT)) {
      ctx.addIssue({
        code: 'custom',
        path: ['MB_USER_AGENT'],
        message: 'MB_USER_AGENT must look like "Earshot/<version> ( <contact> )"',
      });
    }
    if (c.ATTESTATION_REQUIRED) {
      // Both platforms register, so both verifiers must be configured (SPEC §12 M6).
      for (const key of [
        'PLAY_INTEGRITY_PACKAGE_NAME',
        'PLAY_INTEGRITY_SERVICE_ACCOUNT',
        'APP_ATTEST_APP_ID',
      ] as const) {
        if (!c[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when ATTESTATION_REQUIRED is true`,
          });
        }
      }
      if (
        c.PLAY_INTEGRITY_SERVICE_ACCOUNT &&
        !parseServiceAccount(c.PLAY_INTEGRITY_SERVICE_ACCOUNT)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['PLAY_INTEGRITY_SERVICE_ACCOUNT'],
          message: 'must be a base64 service-account JSON key with client_email and private_key',
        });
      }
      if (c.APP_ATTEST_APP_ID && !APP_ID_FORM.test(c.APP_ATTEST_APP_ID)) {
        ctx.addIssue({
          code: 'custom',
          path: ['APP_ATTEST_APP_ID'],
          message: 'must look like "<Team ID>.<bundle id>"',
        });
      }
    }
  });

export type Config = z.infer<typeof ConfigSchema>;

/** Validates the environment at start-up. Throws with every problem listed; never echoes values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n  ${problems.join('\n  ')}`);
  }
  return parsed.data;
}
