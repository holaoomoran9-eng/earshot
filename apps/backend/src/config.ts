import { z } from 'zod';

const base64Key = z
  .string()
  .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 random bytes in base64');

/** SPEC §7 rule 4: `Earshot/<version> ( <contact> )`. */
const MB_USER_AGENT_FORM = /^Earshot\/\S+ \( \S.* \)$/;

export const ConfigSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().int().min(1).max(65535).default(8080),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    ENCOUNTER_REF_KEY: base64Key,
    DEDUPE_KEY: base64Key,
    CATALOG_MODE: z.enum(['passthrough', 'musicbrainz']),
    MB_USER_AGENT: z.string().optional(),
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
