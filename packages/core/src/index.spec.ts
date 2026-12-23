import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  A2UIMessageSchema,
  SIDEKICK_CORE_VERSION,
  SidekickEventSchema,
  SidekickModeSchema,
  applyDataModelUpdate,
  createSSEParser,
  defineA2UICatalog,
  defineSidekickTools,
  parseSSEStream,
} from './index.js';

describe('@twoboots/sidekick-core barrel exports', () => {
  it('exports the package version and all public runtime helpers and schemas', () => {
    expect(SIDEKICK_CORE_VERSION).toBe('0.6.0');
    expect(SidekickModeSchema.parse('command')).toBe('command');
    expect(typeof defineSidekickTools).toBe('function');
    expect(typeof defineA2UICatalog).toBe('function');
    expect(typeof applyDataModelUpdate).toBe('function');
    expect(typeof createSSEParser).toBe('function');
    expect(typeof parseSSEStream).toBe('function');
    expect(A2UIMessageSchema).toBeDefined();
    expect(SidekickEventSchema).toBeDefined();
  });

  it('supports Zod 4 native JSON schema generation via defineSidekickTools', () => {
    const tools = defineSidekickTools({
      search: {
        description: 'Search workspace items',
        scope: 'app',
        tier: 'read',
        input: z.object({ query: z.string() }),
      },
    });
    const schemas = tools.toJSONSchemas();
    expect(schemas[0]?.parameters).toMatchObject({
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
    });
  });
});
