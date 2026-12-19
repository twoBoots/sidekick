import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  defineSidekickTools,
  type SidekickToolDefinition,
  type SidekickToolInput,
} from './tools.js';

function createCatalog() {
  return defineSidekickTools({
    navigateToView: {
      description: 'Navigate to a workspace view.',
      scope: 'app',
      tier: 'read',
      input: z.object({
        view: z.enum(['board', 'analytics', 'settings']),
      }),
    },
    filterTaskBoard: {
      description: 'Filter visible tasks on the board.',
      scope: 'view',
      tier: 'read',
      input: z.object({
        status: z.enum(['todo', 'in_progress', 'done']).optional(),
        query: z.string().max(120).optional(),
      }),
    },
    archiveCompletedTasks: {
      description: 'Archive all completed tasks.',
      scope: 'view',
      tier: 'confirm',
      input: z.object({
        projectId: z.string().min(1),
      }),
    },
  });
}

describe('defineSidekickTools', () => {
  it('attaches tool names to definitions and exposes tools/definitions safely', () => {
    const catalog = createCatalog();

    expect(catalog.tools.navigateToView.name).toBe('navigateToView');
    expect(catalog.tools.filterTaskBoard.name).toBe('filterTaskBoard');
    expect(catalog.definitions.archiveCompletedTasks.name).toBe('archiveCompletedTasks');
    expect(catalog.definitions.archiveCompletedTasks.tier).toBe('confirm');
    expect(Object.isFrozen(catalog.tools)).toBe(true);
    expect(Object.isFrozen(catalog.tools.navigateToView)).toBe(true);

    const typedTool: SidekickToolDefinition<typeof catalog.tools.filterTaskBoard.input> =
      catalog.tools.filterTaskBoard;
    const sampleInput: SidekickToolInput<typeof typedTool> = { status: 'todo', query: 'bug' };
    expect(sampleInput.status).toBe('todo');
  });

  it('lists all registered tools and looks up safely without prototype leakage', () => {
    const catalog = createCatalog();

    expect(catalog.list().map((tool) => tool.name)).toEqual([
      'navigateToView',
      'filterTaskBoard',
      'archiveCompletedTasks',
    ]);

    expect(catalog.get('filterTaskBoard')?.scope).toBe('view');
    expect(catalog.get('nonExistent')).toBeUndefined();
    expect(catalog.get('__proto__')).toBeUndefined();
    expect(catalog.get('constructor')).toBeUndefined();
    expect(catalog.get('toString')).toBeUndefined();
    expect(catalog.get('hasOwnProperty')).toBeUndefined();
  });

  it('intersects active tool names, deduplicates preserving order, and ignores unknown or prototype keys', () => {
    const catalog = createCatalog();

    const selected = catalog.selectActive([
      'filterTaskBoard',
      '__proto__',
      'constructor',
      'unknownTool',
      'filterTaskBoard',
      'navigateToView',
      'toString',
      'navigateToView',
    ]);

    expect(selected.map((tool) => tool.name)).toEqual(['filterTaskBoard', 'navigateToView']);
  });

  it('generates Zod 4 JSON Schemas for all tools or a filtered active subset', () => {
    const catalog = createCatalog();

    const allSchemas = catalog.toJSONSchemas();
    expect(allSchemas).toHaveLength(3);
    expect(allSchemas[0]).toMatchObject({
      name: 'navigateToView',
      description: 'Navigate to a workspace view.',
      scope: 'app',
      tier: 'read',
      parameters: {
        type: 'object',
        properties: {
          view: {
            type: 'string',
            enum: ['board', 'analytics', 'settings'],
          },
        },
        required: ['view'],
      },
    });

    const filteredSchemas = catalog.toJSONSchemas([
      'archiveCompletedTasks',
      'missing',
      'constructor',
    ]);
    expect(filteredSchemas).toHaveLength(1);
    expect(filteredSchemas[0]?.name).toBe('archiveCompletedTasks');
    expect(filteredSchemas[0]?.tier).toBe('confirm');

    expect(catalog.toJSONSchemas([])).toEqual([]);
  });

  it('validates runtime tool arguments without throwing', () => {
    const catalog = createCatalog();

    const valid = catalog.validateArgs('filterTaskBoard', { status: 'in_progress', query: 'ui' });
    expect(valid).toEqual({
      ok: true,
      data: { status: 'in_progress', query: 'ui' },
    });

    const invalidArgs = catalog.validateArgs('archiveCompletedTasks', { projectId: '' });
    expect(invalidArgs.ok).toBe(false);
    if (!invalidArgs.ok) {
      expect(invalidArgs.error).toBeInstanceOf(z.ZodError);
    }

    const unknown = catalog.validateArgs('constructor', {});
    expect(unknown).toEqual({ ok: false, error: 'unknown_tool' });

    const missing = catalog.validateArgs('unknownTool', {});
    expect(missing).toEqual({ ok: false, error: 'unknown_tool' });
  });

  it('rejects forbidden prototype-polluting or empty tool names at definition time', () => {
    expect(() =>
      defineSidekickTools({
        '': {
          description: 'Invalid empty name',
          scope: 'app',
          tier: 'read',
          input: z.object({}),
        },
      }),
    ).toThrow(/tool name/i);

    expect(() =>
      defineSidekickTools({
        constructor: {
          description: 'Invalid constructor name',
          scope: 'app',
          tier: 'read',
          input: z.object({}),
        },
      }),
    ).toThrow(/forbidden/i);

    expect(() =>
      defineSidekickTools({
        prototype: {
          description: 'Invalid prototype name',
          scope: 'app',
          tier: 'read',
          input: z.object({}),
        },
      }),
    ).toThrow(/forbidden/i);
  });
});
