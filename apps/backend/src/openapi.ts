import { z } from 'zod';
import { ErrorResponse, endpoints } from '@earshot/protocol';

const ERRORS: Record<string, string> = {
  '400': 'invalid_request',
  '401': 'unauthorized',
  '429': 'rate_limited (with Retry-After)',
  '500': 'server_error',
};

const json = (schema: z.ZodType, io: 'input' | 'output') => ({
  'application/json': { schema: z.toJSONSchema(schema, { io, unrepresentable: 'any' }) },
});

/** OpenAPI 3.1 document generated from the protocol registry (SPEC §7). */
export function buildOpenApi(version: string): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of endpoints) {
    const responses: Record<string, unknown> = {
      [String(e.status)]: {
        description: 'Success',
        ...('response' in e && e.response ? { content: json(e.response, 'output') } : {}),
      },
    };
    for (const [code, desc] of Object.entries(ERRORS)) {
      if (code === '401' && !e.auth) continue;
      responses[code] = { description: desc, content: json(ErrorResponse, 'output') };
    }
    const op: Record<string, unknown> = {
      operationId: e.id,
      summary: e.summary,
      security: e.auth ? [{ deviceSecret: [] }] : [],
      responses,
    };
    if ('request' in e && e.request)
      op.requestBody = { required: true, content: json(e.request, 'input') };
    if ('query' in e && e.query) {
      const schema = z.toJSONSchema(e.query, { io: 'input' }) as {
        properties?: Record<string, unknown>;
        required?: string[];
      };
      op.parameters = Object.entries(schema.properties ?? {}).map(([name, s]) => ({
        name,
        in: 'query',
        required: schema.required?.includes(name) ?? false,
        schema: s,
      }));
    }
    (paths[e.path] ??= {})[e.method.toLowerCase()] = op;
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Earshot API', version },
    components: {
      securitySchemes: {
        deviceSecret: {
          type: 'http',
          scheme: 'bearer',
          description: 'Device secret from POST /v1/devices',
        },
      },
    },
    paths,
  };
}

export function renderOpenApi(): string {
  return `${JSON.stringify(buildOpenApi('1'), null, 2)}\n`;
}
