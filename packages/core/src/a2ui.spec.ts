import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  A2UIComponentNodeSchema,
  A2UIDataBindingSchema,
  A2UIDeleteSurfaceSchema,
  A2UIMessageSchema,
  A2UIUpdateComponentsSchema,
  A2UIUpdateDataModelSchema,
  applyDataModelUpdate,
  defineA2UICatalog,
  isDataBinding,
  parseJsonPointer,
  resolveJsonPointer,
} from './a2ui.js';

describe('A2UI v1.0 schemas', () => {
  it('validates RFC 6901 data bindings strictly', () => {
    expect(A2UIDataBindingSchema.safeParse({ '@path': '/tasks/0/title' }).success).toBe(true);
    expect(A2UIDataBindingSchema.safeParse({ '@path': '/' }).success).toBe(true);
    expect(A2UIDataBindingSchema.safeParse({ '@path': 'tasks/0' }).success).toBe(false);
    expect(A2UIDataBindingSchema.safeParse({ '@path': '' }).success).toBe(false);
    expect(A2UIDataBindingSchema.safeParse({ '@path': '/a', extra: true }).success).toBe(false);
  });

  it('validates component nodes with flat serializable props and optional children', () => {
    const parsed = A2UIComponentNodeSchema.parse({
      id: 'card-1',
      component: 'StatCard',
      title: 'Open Tasks',
      count: { '@path': '/metrics/openCount' },
      children: ['badge-1'],
    });

    expect(parsed.id).toBe('card-1');
    expect(parsed.component).toBe('StatCard');
    expect(parsed.children).toEqual(['badge-1']);
    expect(parsed['count']).toEqual({ '@path': '/metrics/openCount' });

    expect(A2UIComponentNodeSchema.safeParse({ id: '', component: 'StatCard' }).success).toBe(
      false,
    );
    expect(A2UIComponentNodeSchema.safeParse({ id: 'card-1', component: '' }).success).toBe(false);
  });

  it('validates updateComponents, updateDataModel, and deleteSurface operation schemas', () => {
    expect(
      A2UIUpdateComponentsSchema.safeParse({
        surfaceId: 'board-summary',
        components: [{ id: 'root', component: 'Panel', children: [] }],
      }).success,
    ).toBe(true);

    expect(
      A2UIUpdateDataModelSchema.safeParse({
        surfaceId: 'board-summary',
        path: '/metrics/openCount',
        value: 14,
      }).success,
    ).toBe(true);

    expect(
      A2UIUpdateDataModelSchema.safeParse({
        surfaceId: 'board-summary',
        value: { metrics: { openCount: 14 } },
      }).success,
    ).toBe(true);

    expect(
      A2UIUpdateDataModelSchema.safeParse({
        surfaceId: 'board-summary',
        path: 'relative/path',
        value: 1,
      }).success,
    ).toBe(false);

    expect(A2UIDeleteSurfaceSchema.safeParse({ surfaceId: 'board-summary' }).success).toBe(true);
    expect(A2UIDeleteSurfaceSchema.safeParse({ surfaceId: '' }).success).toBe(false);
  });

  it('validates A2UIMessageSchema version 1.0 and rejects ambiguous multi-op payloads', () => {
    expect(
      A2UIMessageSchema.safeParse({
        version: '1.0',
        updateComponents: {
          surfaceId: 's1',
          components: [{ id: 'n1', component: 'Text', text: 'Hello' }],
        },
      }).success,
    ).toBe(true);

    expect(
      A2UIMessageSchema.safeParse({
        version: '1.0',
        updateDataModel: {
          surfaceId: 's1',
          path: '/title',
          value: 'Summary',
        },
      }).success,
    ).toBe(true);

    expect(
      A2UIMessageSchema.safeParse({
        version: '1.0',
        deleteSurface: { surfaceId: 's1' },
      }).success,
    ).toBe(true);

    // Rejects wrong version
    expect(
      A2UIMessageSchema.safeParse({
        version: '0.9',
        deleteSurface: { surfaceId: 's1' },
      }).success,
    ).toBe(false);

    // Rejects ambiguous multi-op payload
    expect(
      A2UIMessageSchema.safeParse({
        version: '1.0',
        updateComponents: { surfaceId: 's1', components: [] },
        deleteSurface: { surfaceId: 's1' },
      }).success,
    ).toBe(false);

    // Rejects empty op payload
    expect(A2UIMessageSchema.safeParse({ version: '1.0' }).success).toBe(false);
  });
});

describe('defineA2UICatalog', () => {
  it('supports shorthand Zod schemas and descriptor objects, validates props, and exports JSON Schemas', () => {
    const catalog = defineA2UICatalog({
      StatCard: z.object({
        label: z.string(),
        value: z.number(),
      }),
      Badge: {
        description: 'Inline status badge',
        props: z.object({
          tone: z.enum(['neutral', 'success', 'warning']),
          text: z.string().min(1),
        }),
      },
      Divider: {},
    });

    expect(catalog.has('StatCard')).toBe(true);
    expect(catalog.has('constructor')).toBe(false);
    expect(catalog.get('Badge')?.description).toBe('Inline status badge');
    expect(catalog.get('toString')).toBeUndefined();
    expect(catalog.list().map((item) => item.name)).toEqual(['StatCard', 'Badge', 'Divider']);

    expect(catalog.validateProps('StatCard', { label: 'Total', value: 5 })).toEqual({
      ok: true,
      data: { label: 'Total', value: 5 },
    });

    const invalid = catalog.validateProps('Badge', { tone: 'bad', text: '' });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error).toBeInstanceOf(z.ZodError);
    }

    expect(catalog.validateProps('Divider', { orientation: 'horizontal' })).toEqual({
      ok: true,
      data: { orientation: 'horizontal' },
    });

    expect(catalog.validateProps('Missing', {})).toEqual({
      ok: false,
      error: 'unknown_component',
    });

    const jsonSchemas = catalog.toJSONSchemas();
    expect(jsonSchemas['StatCard']?.props).toMatchObject({
      type: 'object',
      properties: {
        label: { type: 'string' },
        value: { type: 'number' },
      },
    });
    expect(jsonSchemas['Badge']?.description).toBe('Inline status badge');
    expect(jsonSchemas['Divider']?.props).toBeUndefined();
  });

  it('rejects forbidden or empty component names', () => {
    expect(() => defineA2UICatalog({ '': {} })).toThrow(/component name/i);
    expect(() => defineA2UICatalog({ constructor: {} })).toThrow(/forbidden/i);
    expect(() => defineA2UICatalog({ prototype: {} })).toThrow(/forbidden/i);
  });
});

describe('RFC 6901 JSON Pointer helpers', () => {
  it('detects A2UI data bindings', () => {
    expect(isDataBinding({ '@path': '/user/name' })).toBe(true);
    expect(isDataBinding({ '@path': '/' })).toBe(true);
    expect(isDataBinding({ '@path': 'user/name' })).toBe(false);
    expect(isDataBinding({ '@path': '/a', other: 1 })).toBe(false);
    expect(isDataBinding(null)).toBe(false);
    expect(isDataBinding('/user/name')).toBe(false);
  });

  it('parses RFC 6901 pointers, unescapes ~1 and ~0 in order, and blocks dangerous segments', () => {
    expect(parseJsonPointer('/')).toEqual([]);
    expect(parseJsonPointer('/user/name')).toEqual(['user', 'name']);
    expect(parseJsonPointer('/a~1b/c~0d/~01')).toEqual(['a/b', 'c~d', '~1']);
    expect(parseJsonPointer('/a//b')).toEqual(['a', '', 'b']);

    expect(() => parseJsonPointer('')).toThrow(/start with "\/"/);
    expect(() => parseJsonPointer('user/name')).toThrow(/start with "\/"/);
    expect(() => parseJsonPointer('/__proto__/polluted')).toThrow(/forbidden/i);
    expect(() => parseJsonPointer('/a/constructor')).toThrow(/forbidden/i);
    expect(() => parseJsonPointer('/prototype')).toThrow(/forbidden/i);
  });

  it('resolves values safely across objects and arrays', () => {
    const root = {
      user: { name: 'Ada', 'role/title': 'Lead', 'tilde~key': true },
      items: ['first', { nested: 42 }],
    };

    expect(resolveJsonPointer(root, '/')).toEqual(root);
    expect(resolveJsonPointer(root, '/user/name')).toBe('Ada');
    expect(resolveJsonPointer(root, '/user/role~1title')).toBe('Lead');
    expect(resolveJsonPointer(root, '/user/tilde~0key')).toBe(true);
    expect(resolveJsonPointer(root, '/items/0')).toBe('first');
    expect(resolveJsonPointer(root, '/items/1/nested')).toBe(42);
    expect(resolveJsonPointer(root, '/items/99')).toBeUndefined();
    expect(resolveJsonPointer(root, '/items/notANumber')).toBeUndefined();
    expect(resolveJsonPointer(root, '/user/name/sub')).toBeUndefined();
    expect(resolveJsonPointer(root, '/user/toString')).toBeUndefined();
    expect(resolveJsonPointer(root, '/missing/path')).toBeUndefined();
    expect(() => resolveJsonPointer(root, '/__proto__')).toThrow(/forbidden/i);
  });

  it('applies immutable upserts, root replacements, and null deletions', () => {
    const initial = {
      user: { name: 'Ada', role: 'Admin' },
      count: 1,
    };

    // Nested upsert creating missing intermediate objects
    const updated = applyDataModelUpdate(initial, '/stats/open/total', 7);
    expect(updated).toEqual({
      user: { name: 'Ada', role: 'Admin' },
      count: 1,
      stats: { open: { total: 7 } },
    });
    expect(initial).toEqual({
      user: { name: 'Ada', role: 'Admin' },
      count: 1,
    });

    // Update existing nested field immutably
    const renamed = applyDataModelUpdate(updated, '/user/name', 'Grace');
    expect(renamed['user']).toEqual({ name: 'Grace', role: 'Admin' });
    expect(updated['user']).toEqual({ name: 'Ada', role: 'Admin' });

    // Overwrite non-object intermediate during upsert
    const overwritten = applyDataModelUpdate(initial, '/count/value', 99);
    expect(overwritten['count']).toEqual({ value: 99 });

    // Delete leaf key with value: null
    const deleted = applyDataModelUpdate(updated, '/user/role', null);
    expect(deleted['user']).toEqual({ name: 'Ada' });

    // Delete missing path is a safe no-op
    const noopDelete1 = applyDataModelUpdate(initial, '/missing/deep/key', null);
    expect(noopDelete1).toEqual(initial);
    const noopDelete2 = applyDataModelUpdate(initial, '/count/deep', null);
    expect(noopDelete2).toEqual(initial);
    const noopDelete3 = applyDataModelUpdate(initial, '/nonexistent', null);
    expect(noopDelete3).toEqual(initial);

    // Root replacement with omitted path or '/'
    const replacedRoot = applyDataModelUpdate(initial, undefined, { fresh: true });
    expect(replacedRoot).toEqual({ fresh: true });

    const replacedSlash = applyDataModelUpdate(initial, '/', { replaced: 2 });
    expect(replacedSlash).toEqual({ replaced: 2 });

    // Root clear when value === null
    expect(applyDataModelUpdate(initial, '/', null)).toEqual({});
    expect(applyDataModelUpdate(initial, undefined, null)).toEqual({});
  });

  it('rejects prototype-polluting segments and invalid root values in applyDataModelUpdate', () => {
    const model = { ok: true };

    expect(() => applyDataModelUpdate(model, '/__proto__/polluted', true)).toThrow(/forbidden/i);
    expect(() => applyDataModelUpdate(model, '/nested/constructor', {})).toThrow(/forbidden/i);
    expect(() => applyDataModelUpdate(model, '/prototype', {})).toThrow(/forbidden/i);
    expect(() => applyDataModelUpdate(model, '/', 'not-an-object')).toThrow(/plain object/i);
    expect(() => applyDataModelUpdate(model, '/', ['array'])).toThrow(/plain object/i);

    const maliciousRoot = JSON.parse('{"__proto__":{"polluted":true}}') as Record<string, unknown>;
    expect(() => applyDataModelUpdate(model, '/', maliciousRoot)).toThrow(/forbidden/i);

    const maliciousNested = JSON.parse('{"nested":{"__proto__":{"polluted":true}}}') as Record<
      string,
      unknown
    >;
    expect(() => applyDataModelUpdate(model, '/payload', maliciousNested)).toThrow(/forbidden/i);

    const maliciousArray = JSON.parse('[{"constructor":{"polluted":true}}]') as unknown[];
    expect(() => applyDataModelUpdate(model, '/items', maliciousArray)).toThrow(/forbidden/i);

    expect(model).toEqual({ ok: true });
  });
});
