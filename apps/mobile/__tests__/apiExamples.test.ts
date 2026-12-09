import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ApiExample, checkExample, endpoints } from '@earshot/protocol';

// The app parses backend responses with the same schemas (SPEC §7).
const dir = join(__dirname, '..', '..', '..', 'packages', 'protocol', 'api-examples');

describe('api-examples against the schemas bundled in the app', () => {
  it.each(endpoints.map((e) => [e.id, e] as const))('%s', (id, e) => {
    const example = JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as ApiExample;
    expect(() => checkExample(e, example)).not.toThrow();
  });
});
