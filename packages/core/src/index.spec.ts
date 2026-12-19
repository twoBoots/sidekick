import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SIDEKICK_CORE_VERSION } from './index.js';

describe('@twoboots/sidekick-core smoke', () => {
  it('exports the package version', () => {
    expect(SIDEKICK_CORE_VERSION).toBe('0.1.0');
  });

  it('supports Zod 4 native JSON schema generation', () => {
    const schema = z.object({ query: z.string() });
    const jsonSchema = z.toJSONSchema(schema);
    expect(jsonSchema).toMatchObject({
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
    });
  });
});
