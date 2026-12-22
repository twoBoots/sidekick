import {
  applyDataModelUpdate,
  isDataBinding,
  resolveJsonPointer,
  type A2UIComponentNode,
  type A2UIMessage,
} from '@twoboots/sidekick-core';

const STRUCTURAL_NODE_KEYS = new Set(['id', 'component', 'children']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORBIDDEN_HTML_PROP_KEYS = new Set(['innerhtml', 'outerhtml', 'textcontent', 'v-html']);
const STRING_EVENT_PROP_REGEX = /^on[a-zA-Z]/;

/**
 * Immutable snapshot of an active A2UI v1.0 surface.
 */
export interface A2UISurfaceState {
  readonly surfaceId: string;
  readonly turnId?: string;
  readonly components: ReadonlyMap<string, A2UIComponentNode>;
  readonly rootIds: readonly string[];
  readonly dataModel: Record<string, unknown>;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function computeRootIds(components: ReadonlyMap<string, A2UIComponentNode>): readonly string[] {
  if (components.size === 0) {
    return [];
  }

  const referencedChildIds = new Set<string>();
  for (const node of components.values()) {
    if (node.children !== undefined) {
      for (const childId of node.children) {
        referencedChildIds.add(childId);
      }
    }
  }

  const roots: string[] = [];
  for (const id of components.keys()) {
    if (!referencedChildIds.has(id)) {
      roots.push(id);
    }
  }

  if (roots.length > 0) {
    return roots;
  }

  // Fallback for fully cyclic graphs so cycle detection handles termination during render.
  if (components.has('root')) {
    return ['root'];
  }
  const firstKey = components.keys().next().value;
  return firstKey !== undefined ? [firstKey] : [];
}

/**
 * Immutably applies an A2UI v1.0 message (`updateComponents`, `updateDataModel`, `deleteSurface`)
 * to a surface map and returns the next map.
 */
export function applyA2UIMessageToSurfaces(
  surfaces: ReadonlyMap<string, A2UISurfaceState>,
  message: A2UIMessage,
  turnId?: string,
): ReadonlyMap<string, A2UISurfaceState> {
  if ('updateComponents' in message) {
    const { surfaceId, components } = message.updateComponents;
    const existing = surfaces.get(surfaceId);
    const nextComponents = new Map<string, A2UIComponentNode>(existing?.components);

    for (const node of components) {
      nextComponents.set(node.id, node);
    }

    const resolvedTurnId = existing?.turnId ?? turnId;
    const nextSurface: A2UISurfaceState = {
      surfaceId,
      ...(resolvedTurnId !== undefined ? { turnId: resolvedTurnId } : {}),
      components: nextComponents,
      rootIds: computeRootIds(nextComponents),
      dataModel: existing?.dataModel ?? {},
    };

    const nextSurfaces = new Map(surfaces);
    nextSurfaces.set(surfaceId, nextSurface);
    return nextSurfaces;
  }

  if ('updateDataModel' in message) {
    const { surfaceId, path, value } = message.updateDataModel;
    const existing = surfaces.get(surfaceId);
    const nextDataModel = applyDataModelUpdate(existing?.dataModel ?? {}, path, value);

    const resolvedTurnId = existing?.turnId ?? turnId;
    const nextSurface: A2UISurfaceState = {
      surfaceId,
      ...(resolvedTurnId !== undefined ? { turnId: resolvedTurnId } : {}),
      components: existing?.components ?? new Map<string, A2UIComponentNode>(),
      rootIds: existing?.rootIds ?? [],
      dataModel: nextDataModel,
    };

    const nextSurfaces = new Map(surfaces);
    nextSurfaces.set(surfaceId, nextSurface);
    return nextSurfaces;
  }

  const { surfaceId } = message.deleteSurface;
  if (!surfaces.has(surfaceId)) {
    return surfaces;
  }
  const nextSurfaces = new Map(surfaces);
  nextSurfaces.delete(surfaceId);
  return nextSurfaces;
}

function resolveBindingValue(value: unknown, dataModel: Record<string, unknown>): unknown {
  if (isDataBinding(value)) {
    return resolveJsonPointer(dataModel, value['@path']);
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveBindingValue(item, dataModel));
  }

  if (isPlainRecord(value)) {
    const resolved: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        continue;
      }
      resolved[key] = resolveBindingValue(value[key], dataModel);
    }
    return resolved;
  }

  return value;
}

/**
 * Resolves an A2UI component node's non-structural props, replacing nested `{ "@path": "/..." }`
 * RFC 6901 JSON Pointer bindings against `dataModel`.
 */
export function resolveNodeProps(
  node: A2UIComponentNode,
  dataModel: Record<string, unknown>,
): Record<string, unknown> {
  const props: Record<string, unknown> = {};

  for (const key of Object.keys(node)) {
    if (STRUCTURAL_NODE_KEYS.has(key) || FORBIDDEN_KEYS.has(key)) {
      continue;
    }
    props[key] = resolveBindingValue(node[key], dataModel);
  }

  return props;
}

/**
 * Strips forbidden HTML injection and inline string event handler props (`innerHTML`, `outerHTML`,
 * `textContent`, `v-html`, prototype keys, and string-valued `on*` attributes).
 */
export function sanitizeProps(props: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const key of Object.keys(props)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }
    if (FORBIDDEN_HTML_PROP_KEYS.has(key.toLowerCase())) {
      continue;
    }
    const value = props[key];
    if (typeof value === 'string' && STRING_EVENT_PROP_REGEX.test(key)) {
      continue;
    }
    sanitized[key] = value;
  }

  return sanitized;
}
