import type { SidekickToolDefinition, SidekickToolInput } from '@twoboots/sidekick-core';
import {
  computed,
  inject,
  provide,
  shallowRef,
  type App,
  type ComputedRef,
  type InjectionKey,
} from 'vue';
import type { WebMCPAdapter } from './webmcp.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Runtime context passed as the second argument to a Sidekick client tool handler.
 */
export interface SidekickToolHandlerContext {
  readonly signal: AbortSignal;
}

/**
 * Optional invocation options accepted by `invokeTool` / `invoke`.
 */
export interface SidekickToolInvokeOptions {
  readonly signal?: AbortSignal;
}

/**
 * Handler function executed when a registered Sidekick client tool is invoked.
 */
export type SidekickToolHandler<T extends SidekickToolDefinition = SidekickToolDefinition> = (
  args: SidekickToolInput<T>,
  context: SidekickToolHandlerContext,
) => unknown | Promise<unknown>;

/**
 * Entry stored in the reactive Sidekick tool registry.
 */
export interface RegisteredSidekickTool<T extends SidekickToolDefinition = SidekickToolDefinition> {
  readonly definition: T;
  readonly handler: SidekickToolHandler<T>;
  readonly token: symbol;
}

/**
 * Discriminated result returned by `SidekickInstance.invokeTool`.
 */
export type SidekickToolInvokeResult<TResult = unknown> =
  | { readonly ok: true; readonly result: TResult }
  | { readonly ok: false; readonly error: Error };

/**
 * Lazy context slice getter registered via `registerContext` or `useSidekickContext`.
 */
export type SidekickContextGetter = () => unknown;

/**
 * Options accepted by `createSidekick`.
 */
export interface CreateSidekickOptions {
  readonly webMCPAdapter?: WebMCPAdapter;
}

/**
 * Reactive Sidekick runtime registry and Vue plugin instance.
 */
export interface SidekickInstance {
  readonly webMCPAdapter?: WebMCPAdapter;
  readonly tools: ComputedRef<ReadonlyMap<string, RegisteredSidekickTool>>;
  readonly activeToolNames: ComputedRef<string[]>;
  install(app: App): void;
  registerTool<T extends SidekickToolDefinition>(
    definition: T,
    handler: SidekickToolHandler<T>,
  ): () => void;
  invokeTool(
    toolName: string,
    rawArgs: unknown,
    options?: SidekickToolInvokeOptions,
  ): Promise<SidekickToolInvokeResult>;
  registerContext(key: string, getter: SidekickContextGetter): () => void;
  getContextSnapshot(): Record<string, unknown>;
}

/**
 * Focused tool registry view returned by `useSidekickToolRegistry`.
 */
export interface SidekickToolRegistry {
  readonly tools: ComputedRef<ReadonlyMap<string, RegisteredSidekickTool>>;
  readonly activeToolNames: ComputedRef<string[]>;
  registerTool<T extends SidekickToolDefinition>(
    definition: T,
    handler: SidekickToolHandler<T>,
  ): () => void;
  invokeTool(
    toolName: string,
    rawArgs: unknown,
    options?: SidekickToolInvokeOptions,
  ): Promise<SidekickToolInvokeResult>;
  invoke(
    toolName: string,
    rawArgs: unknown,
    options?: SidekickToolInvokeOptions,
  ): Promise<SidekickToolInvokeResult>;
}

interface RegisteredSidekickContext {
  readonly getter: SidekickContextGetter;
  readonly token: symbol;
}

/**
 * Vue dependency injection key for the active `SidekickInstance`.
 */
export const SIDEKICK_INJECTION_KEY: InjectionKey<SidekickInstance> = Symbol('SidekickInstance');

function assertValidKey(kind: string, key: string): void {
  if (key.length === 0) {
    throw new Error(`Sidekick ${kind} name must be a non-empty string.`);
  }
  if (FORBIDDEN_KEYS.has(key)) {
    throw new Error(`Sidekick ${kind} name "${key}" is forbidden.`);
  }
}

function isSidekickInstance(value: unknown): value is SidekickInstance {
  return (
    typeof value === 'object' &&
    value !== null &&
    'install' in value &&
    typeof (value as { install: unknown }).install === 'function' &&
    'registerTool' in value &&
    typeof (value as { registerTool: unknown }).registerTool === 'function'
  );
}

/**
 * Creates a reactive Sidekick tool & context registry instance that can also be installed as a Vue plugin.
 */
export function createSidekick(options?: CreateSidekickOptions): SidekickInstance {
  const toolsMap = shallowRef<ReadonlyMap<string, RegisteredSidekickTool>>(new Map());
  const contextsMap = shallowRef<ReadonlyMap<string, RegisteredSidekickContext>>(new Map());

  const tools = computed(() => toolsMap.value);
  const activeToolNames = computed(() => Array.from(toolsMap.value.keys()));

  function registerTool<T extends SidekickToolDefinition>(
    definition: T,
    handler: SidekickToolHandler<T>,
  ): () => void {
    assertValidKey('tool', definition.name);

    const token = Symbol(definition.name);
    const next = new Map(toolsMap.value);
    next.set(definition.name, {
      definition,
      handler: handler as SidekickToolHandler,
      token,
    });
    toolsMap.value = next;

    return () => {
      const current = toolsMap.value.get(definition.name);
      if (current?.token !== token) {
        return;
      }
      const updated = new Map(toolsMap.value);
      updated.delete(definition.name);
      toolsMap.value = updated;
    };
  }

  async function invokeTool(
    toolName: string,
    rawArgs: unknown,
    invokeOptions?: SidekickToolInvokeOptions,
  ): Promise<SidekickToolInvokeResult> {
    if (FORBIDDEN_KEYS.has(toolName)) {
      return {
        ok: false,
        error: new Error(`Sidekick tool "${toolName}" is not registered.`),
      };
    }

    const entry = toolsMap.value.get(toolName);
    if (entry === undefined) {
      return {
        ok: false,
        error: new Error(`Sidekick tool "${toolName}" is not registered.`),
      };
    }

    const parsed = entry.definition.input.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error,
      };
    }

    const signal = invokeOptions?.signal ?? new AbortController().signal;

    try {
      const result = await entry.handler(parsed.data, { signal });
      return { ok: true, result };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  function registerContext(key: string, getter: SidekickContextGetter): () => void {
    assertValidKey('context', key);

    const token = Symbol(key);
    const next = new Map(contextsMap.value);
    next.set(key, { getter, token });
    contextsMap.value = next;

    return () => {
      const current = contextsMap.value.get(key);
      if (current?.token !== token) {
        return;
      }
      const updated = new Map(contextsMap.value);
      updated.delete(key);
      contextsMap.value = updated;
    };
  }

  function getContextSnapshot(): Record<string, unknown> {
    const snapshot: Record<string, unknown> = {};
    for (const [key, entry] of contextsMap.value.entries()) {
      if (FORBIDDEN_KEYS.has(key)) {
        continue;
      }
      snapshot[key] = entry.getter();
    }
    return snapshot;
  }

  const instance: SidekickInstance = {
    ...(options?.webMCPAdapter !== undefined ? { webMCPAdapter: options.webMCPAdapter } : {}),
    tools,
    activeToolNames,
    install(app: App) {
      app.provide(SIDEKICK_INJECTION_KEY, instance);
    },
    registerTool,
    invokeTool,
    registerContext,
    getContextSnapshot,
  };

  return instance;
}

/**
 * Provides a `SidekickInstance` in the current Vue component tree.
 * Accepts either an existing `SidekickInstance` or `CreateSidekickOptions`.
 */
export function provideSidekick(
  instanceOrOptions?: SidekickInstance | CreateSidekickOptions,
): SidekickInstance {
  const instance = isSidekickInstance(instanceOrOptions)
    ? instanceOrOptions
    : createSidekick(instanceOrOptions);
  provide(SIDEKICK_INJECTION_KEY, instance);
  return instance;
}

/**
 * Injects the active `SidekickInstance` from the current Vue component tree.
 */
export function useSidekick(): SidekickInstance {
  const instance = inject(SIDEKICK_INJECTION_KEY, null);
  if (instance === null) {
    throw new Error(
      'Sidekick instance not found. Call provideSidekick() or app.use(createSidekick()) first.',
    );
  }
  return instance;
}

/**
 * Returns the reactive tool registry surface from the active `SidekickInstance`.
 */
export function useSidekickToolRegistry(): SidekickToolRegistry {
  const instance = useSidekick();
  return {
    tools: instance.tools,
    activeToolNames: instance.activeToolNames,
    registerTool: instance.registerTool,
    invokeTool: instance.invokeTool,
    invoke: instance.invokeTool,
  };
}
