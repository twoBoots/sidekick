import { z } from 'zod';

const FORBIDDEN_POINTER_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const ARRAY_INDEX_REGEX = /^(?:0|[1-9]\d*)$/;

/**
 * A2UI v1.0 RFC 6901 JSON Pointer data binding object (`{ "@path": "/..." }`).
 */
export const A2UIDataBindingSchema = z.strictObject({
  '@path': z.string().regex(/^\//, 'JSON Pointer must start with "/"'),
});

/**
 * A2UI v1.0 data binding type.
 */
export type A2UIDataBinding = z.infer<typeof A2UIDataBindingSchema>;

/**
 * A2UI v1.0 declarative component node with flat serializable properties.
 */
export const A2UIComponentNodeSchema = z
  .object({
    id: z.string().min(1),
    component: z.string().min(1),
    children: z.array(z.string().min(1)).optional(),
  })
  .catchall(z.unknown());

/**
 * A2UI v1.0 component node type.
 */
export type A2UIComponentNode = z.infer<typeof A2UIComponentNodeSchema>;

/**
 * A2UI v1.0 `updateComponents` operation payload.
 */
export const A2UIUpdateComponentsSchema = z.object({
  surfaceId: z.string().min(1),
  components: z.array(A2UIComponentNodeSchema),
});

/**
 * A2UI v1.0 `updateComponents` payload type.
 */
export type A2UIUpdateComponents = z.infer<typeof A2UIUpdateComponentsSchema>;

/**
 * A2UI v1.0 `updateDataModel` operation payload using RFC 6901 JSON Pointer paths.
 */
export const A2UIUpdateDataModelSchema = z.object({
  surfaceId: z.string().min(1),
  path: z.string().regex(/^\//, 'JSON Pointer must start with "/"').optional(),
  value: z.unknown(),
});

/**
 * A2UI v1.0 `updateDataModel` payload type.
 */
export type A2UIUpdateDataModel = z.infer<typeof A2UIUpdateDataModelSchema>;

/**
 * A2UI v1.0 `deleteSurface` operation payload.
 */
export const A2UIDeleteSurfaceSchema = z.object({
  surfaceId: z.string().min(1),
});

/**
 * A2UI v1.0 `deleteSurface` payload type.
 */
export type A2UIDeleteSurface = z.infer<typeof A2UIDeleteSurfaceSchema>;

/**
 * Strict A2UI v1.0 message envelope allowing exactly one operation per frame.
 */
export const A2UIMessageSchema = z.union([
  z.strictObject({
    version: z.literal('1.0'),
    updateComponents: A2UIUpdateComponentsSchema,
  }),
  z.strictObject({
    version: z.literal('1.0'),
    updateDataModel: A2UIUpdateDataModelSchema,
  }),
  z.strictObject({
    version: z.literal('1.0'),
    deleteSurface: A2UIDeleteSurfaceSchema,
  }),
]);

/**
 * Strict A2UI v1.0 message type.
 */
export type A2UIMessage = z.infer<typeof A2UIMessageSchema>;

/**
 * Component entry configuration accepted by `defineA2UICatalog`.
 */
export interface A2UICatalogEntryConfig<TProps extends z.ZodType = z.ZodType> {
  readonly description?: string;
  readonly props?: TProps;
}

/**
 * Input entry accepted in a component catalog definition (either a Zod schema or descriptor object).
 */
export type A2UICatalogInputEntry = z.ZodType | A2UICatalogEntryConfig;

/**
 * Normalized catalog component entry.
 */
export interface A2UICatalogComponentDefinition {
  readonly name: string;
  readonly description?: string;
  readonly props?: z.ZodType;
}

/**
 * Result of validating resolved component props against an A2UI catalog manifest.
 */
export type A2UICatalogPropValidationResult =
  | { readonly ok: true; readonly data: Record<string, unknown> }
  | { readonly ok: false; readonly error: 'unknown_component' | z.ZodError };

/**
 * JSON Schema export entry for an A2UI catalog component.
 */
export interface A2UICatalogComponentJSONSchema {
  readonly description?: string;
  readonly props?: Record<string, unknown>;
}

/**
 * Host-defined A2UI component catalog manifest with optional Zod-backed prop schemas.
 */
export interface A2UICatalogManifest {
  readonly components: Readonly<Record<string, A2UICatalogComponentDefinition>>;
  has(name: string): boolean;
  get(name: string): A2UICatalogComponentDefinition | undefined;
  list(): readonly A2UICatalogComponentDefinition[];
  validateProps(name: string, props: Record<string, unknown>): A2UICatalogPropValidationResult;
  toJSONSchemas(): Record<string, A2UICatalogComponentJSONSchema>;
}

function isZodSchema(value: unknown): value is z.ZodType {
  return value instanceof z.ZodType;
}

/**
 * Defines a prototype-safe A2UI component catalog manifest with optional Zod 4 prop validation.
 */
export function defineA2UICatalog(
  entries: Record<string, A2UICatalogInputEntry>,
): A2UICatalogManifest {
  const normalized: Record<string, A2UICatalogComponentDefinition> = {};
  const ordered: A2UICatalogComponentDefinition[] = [];

  for (const name of Object.keys(entries)) {
    if (name.length === 0) {
      throw new Error('A2UI catalog component name must be a non-empty string.');
    }
    if (FORBIDDEN_POINTER_SEGMENTS.has(name)) {
      throw new Error(`A2UI catalog component name "${name}" is forbidden.`);
    }

    const rawEntry = entries[name];
    const definition: A2UICatalogComponentDefinition = isZodSchema(rawEntry)
      ? Object.freeze({ name, props: rawEntry })
      : Object.freeze({
          name,
          ...(rawEntry.description !== undefined ? { description: rawEntry.description } : {}),
          ...(rawEntry.props !== undefined ? { props: rawEntry.props } : {}),
        });

    normalized[name] = definition;
    ordered.push(definition);
  }

  const frozenMap = Object.freeze(normalized);

  function has(name: string): boolean {
    return Object.hasOwn(frozenMap, name);
  }

  function get(name: string): A2UICatalogComponentDefinition | undefined {
    if (!has(name)) {
      return undefined;
    }
    return frozenMap[name];
  }

  function list(): readonly A2UICatalogComponentDefinition[] {
    return [...ordered];
  }

  function validateProps(
    name: string,
    props: Record<string, unknown>,
  ): A2UICatalogPropValidationResult {
    const entry = get(name);
    if (entry === undefined) {
      return { ok: false, error: 'unknown_component' };
    }
    if (entry.props === undefined) {
      return { ok: true, data: props };
    }

    const parsed = entry.props.safeParse(props);
    if (!parsed.success) {
      return { ok: false, error: parsed.error };
    }

    return { ok: true, data: parsed.data as Record<string, unknown> };
  }

  function toJSONSchemas(): Record<string, A2UICatalogComponentJSONSchema> {
    const result: Record<string, A2UICatalogComponentJSONSchema> = {};
    for (const entry of ordered) {
      result[entry.name] = {
        ...(entry.description !== undefined ? { description: entry.description } : {}),
        ...(entry.props !== undefined
          ? { props: z.toJSONSchema(entry.props) as Record<string, unknown> }
          : {}),
      };
    }
    return result;
  }

  return {
    components: frozenMap,
    has,
    get,
    list,
    validateProps,
    toJSONSchemas,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Type guard checking whether an unknown value is an A2UI v1.0 `{ "@path": "/..." }` binding.
 */
export function isDataBinding(value: unknown): value is A2UIDataBinding {
  return A2UIDataBindingSchema.safeParse(value).success;
}

/**
 * Parses an RFC 6901 JSON Pointer (requiring leading `/`) into unescaped segments,
 * rejecting non-`/` pointers and prototype-polluting segments (`__proto__`, `constructor`, `prototype`).
 */
export function parseJsonPointer(pointer: string): string[] {
  if (!pointer.startsWith('/')) {
    throw new Error(`Invalid JSON Pointer "${pointer}": must start with "/".`);
  }
  if (pointer === '/') {
    return [];
  }

  const rawSegments = pointer.slice(1).split('/');
  return rawSegments.map((segment) => {
    const unescaped = segment.replace(/~1/g, '/').replace(/~0/g, '~');
    if (FORBIDDEN_POINTER_SEGMENTS.has(unescaped)) {
      throw new Error(`Invalid JSON Pointer "${pointer}": forbidden segment "${unescaped}".`);
    }
    return unescaped;
  });
}

/**
 * Resolves an RFC 6901 JSON Pointer against an unknown root data model safely without prototype traversal.
 */
export function resolveJsonPointer(root: unknown, pointer: string): unknown {
  const segments = parseJsonPointer(pointer);
  let current: unknown = root;

  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }

    if (Array.isArray(current)) {
      if (!ARRAY_INDEX_REGEX.test(segment)) {
        return undefined;
      }
      const index = Number(segment);
      current = index < current.length ? current[index] : undefined;
      continue;
    }

    if (!Object.hasOwn(current, segment)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function assertSafeValue(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      assertSafeValue(item);
    }
    return;
  }

  if (isPlainRecord(value)) {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_POINTER_SEGMENTS.has(key)) {
        throw new Error(`Forbidden prototype-polluting key "${key}" in data model.`);
      }
      assertSafeValue(value[key]);
    }
  }
}

function assertSafeRecord(record: Record<string, unknown>): Record<string, unknown> {
  assertSafeValue(record);
  return { ...record };
}

function updateRecordAtSegments(
  current: Record<string, unknown>,
  segments: readonly string[],
  depth: number,
  value: unknown,
): Record<string, unknown> {
  const key = segments[depth];
  const isLeaf = depth === segments.length - 1;

  if (value === null) {
    if (!Object.hasOwn(current, key)) {
      return { ...current };
    }
    if (isLeaf) {
      const next = { ...current };
      delete next[key];
      return next;
    }
    const child = current[key];
    if (!isPlainRecord(child)) {
      return { ...current };
    }
    return {
      ...current,
      [key]: updateRecordAtSegments(child, segments, depth + 1, null),
    };
  }

  if (isLeaf) {
    return {
      ...current,
      [key]: value,
    };
  }

  const existingChild = Object.hasOwn(current, key) ? current[key] : undefined;
  const childRecord = isPlainRecord(existingChild) ? existingChild : {};
  return {
    ...current,
    [key]: updateRecordAtSegments(childRecord, segments, depth + 1, value),
  };
}

/**
 * Immutably applies an A2UI `updateDataModel` operation at an RFC 6901 JSON Pointer path.
 * - Omitted `path` or `'/'` replaces the root model (or clears to `{}` when `value === null`).
 * - Nested non-null values upsert, auto-creating missing intermediate objects.
 * - `value === null` deletes the target key if present.
 * - Rejects prototype-polluting segments (`__proto__`, `constructor`, `prototype`).
 */
export function applyDataModelUpdate(
  model: Record<string, unknown>,
  path: string | undefined,
  value: unknown,
): Record<string, unknown> {
  if (path === undefined || path === '/') {
    if (value === null) {
      return {};
    }
    if (!isPlainRecord(value)) {
      throw new TypeError('Root data model replacement value must be a plain object or null.');
    }
    return assertSafeRecord(value);
  }

  const segments = parseJsonPointer(path);
  assertSafeValue(value);
  return updateRecordAtSegments(model, segments, 0, value);
}
