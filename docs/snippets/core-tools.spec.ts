import { applyDataModelUpdate, defineSidekickTools } from '@twoboots/sidekick-core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

describe('docs snippet: core-tools', () => {
  it('defines a shared tool catalog, filters active tools, exports JSON Schemas, validates args, and updates an A2UI data model', () => {
    const toolCatalog = defineSidekickTools({
      filterTasks: {
        description: 'Filter visible workspace tasks by status.',
        scope: 'view',
        tier: 'read',
        input: z.object({
          status: z.enum(['todo', 'in_progress', 'done']),
        }),
      },
      archiveProject: {
        description: 'Archive an entire workspace project.',
        scope: 'app',
        tier: 'explicit',
        input: z.object({
          projectId: z.string().min(1),
        }),
      },
    });

    const active = toolCatalog.selectActive(['filterTasks']);
    expect(active.map((tool) => tool.name)).toEqual(['filterTasks']);

    const schemas = toolCatalog.toJSONSchemas(['filterTasks']);
    expect(schemas).toHaveLength(1);
    expect(schemas[0]?.name).toBe('filterTasks');
    expect(schemas[0]?.tier).toBe('read');

    const valid = toolCatalog.validateArgs('filterTasks', { status: 'in_progress' });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.status).toBe('in_progress');
    }

    const invalid = toolCatalog.validateArgs('filterTasks', { status: 'invalid_status' });
    expect(invalid.ok).toBe(false);

    let model: Record<string, unknown> = {};
    model = applyDataModelUpdate(model, '/tasks/openCount', 4);
    model = applyDataModelUpdate(model, '/tasks/obsoleteFlag', true);
    model = applyDataModelUpdate(model, '/tasks/obsoleteFlag', null);

    expect(model).toEqual({ tasks: { openCount: 4 } });
  });
});
