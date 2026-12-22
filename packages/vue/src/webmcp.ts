import type { SidekickToolDefinition, SidekickToolInput } from '@twoboots/sidekick-core';
import { z } from 'zod';

/**
 * Tool descriptor passed to VueUse's `useWebMCP` or native `document.modelContext.registerTool`.
 */
export interface WebMCPToolRegistration {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly annotations?: {
    readonly readOnlyHint?: boolean;
  };
  readonly execute: (
    input: Record<string, unknown>,
    context?: { readonly signal: AbortSignal },
  ) => unknown | Promise<unknown>;
}

/**
 * Optional cleanup handle returned by custom WebMCP adapters.
 */
export type WebMCPAdapterResult =
  | (() => void)
  | {
      readonly stop?: () => void;
      readonly unregister?: () => void;
    }
  | void;

/**
 * Adapter function matching VueUse's `useWebMCP` signature for progressive WebMCP mirroring.
 */
export type WebMCPAdapter = (registration: WebMCPToolRegistration) => WebMCPAdapterResult;

/**
 * Subset of the browser's experimental `document.modelContext` API used for native registration.
 */
export interface NativeModelContext {
  registerTool?: (
    registration: WebMCPToolRegistration,
    options?: { readonly signal?: AbortSignal },
  ) => unknown;
  unregisterTool?: (name: string) => unknown;
}

/**
 * Options for `mirrorToolToWebMCP`.
 */
export interface MirrorToolToWebMCPOptions {
  readonly webMCPAdapter?: WebMCPAdapter;
  readonly document?: Document;
}

/**
 * Handle returned by `mirrorToolToWebMCP` for idempotent teardown.
 */
export interface WebMCPMirrorHandle {
  readonly isSupported: boolean;
  dispose(): void;
}

const nativeOwnershipTokens = new WeakMap<object, Map<string, symbol>>();

const UNSUPPORTED_WEBMCP_HANDLE: WebMCPMirrorHandle = Object.freeze({
  isSupported: false,
  dispose: () => {},
});

function getNativeTokenMap(modelContext: object): Map<string, symbol> {
  let map = nativeOwnershipTokens.get(modelContext);
  if (map === undefined) {
    map = new Map<string, symbol>();
    nativeOwnershipTokens.set(modelContext, map);
  }
  return map;
}

function invokeOptionalCleanup(result: unknown): void {
  if (typeof result === 'function') {
    (result as () => void)();
    return;
  }
  if (typeof result === 'object' && result !== null) {
    const candidate = result as { stop?: unknown; unregister?: unknown };
    if (typeof candidate.stop === 'function') {
      (candidate.stop as () => void)();
      return;
    }
    if (typeof candidate.unregister === 'function') {
      (candidate.unregister as () => void)();
    }
  }
}

/**
 * Progressively mirrors a Sidekick tool definition to WebMCP (`webMCPAdapter` or native
 * `document.modelContext`) using Zod 4's `z.toJSONSchema()`.
 * Degrades cleanly to a no-op during SSR or when WebMCP is unavailable.
 */
export function mirrorToolToWebMCP<T extends SidekickToolDefinition>(
  definition: T,
  handler: (
    args: SidekickToolInput<T>,
    context: { readonly signal: AbortSignal },
  ) => unknown | Promise<unknown>,
  options?: MirrorToolToWebMCPOptions,
): WebMCPMirrorHandle {
  const doc = options?.document ?? (typeof document !== 'undefined' ? document : undefined);
  if (doc === undefined) {
    return UNSUPPORTED_WEBMCP_HANDLE;
  }

  const adapter = options?.webMCPAdapter;
  const modelContext = (doc as Document & { modelContext?: NativeModelContext }).modelContext;
  const hasNative =
    modelContext !== undefined &&
    modelContext !== null &&
    typeof modelContext.registerTool === 'function';

  if (adapter === undefined && !hasNative) {
    return UNSUPPORTED_WEBMCP_HANDLE;
  }

  const registration: WebMCPToolRegistration = {
    name: definition.name,
    description: definition.description,
    inputSchema: z.toJSONSchema(definition.input) as Record<string, unknown>,
    annotations: {
      readOnlyHint: definition.tier === 'read',
    },
    execute: async (rawInput, context) => {
      const parsed = definition.input.safeParse(rawInput);
      if (!parsed.success) {
        throw parsed.error;
      }
      const signal = context?.signal ?? new AbortController().signal;
      return await handler(parsed.data as SidekickToolInput<T>, { signal });
    },
  };

  if (adapter !== undefined) {
    let disposed = false;
    let adapterResult: WebMCPAdapterResult;
    try {
      adapterResult = adapter(registration);
    } catch {
      return UNSUPPORTED_WEBMCP_HANDLE;
    }

    return {
      isSupported: true,
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        invokeOptionalCleanup(adapterResult);
      },
    };
  }

  // Native `document.modelContext` path
  const nativeContext = modelContext as NativeModelContext & object;
  const registerFn = nativeContext.registerTool;
  if (typeof registerFn !== 'function') {
    return UNSUPPORTED_WEBMCP_HANDLE;
  }

  const controller = new AbortController();
  const token = Symbol(definition.name);
  const tokenMap = getNativeTokenMap(nativeContext);
  tokenMap.set(definition.name, token);

  let nativeResult: unknown;
  try {
    nativeResult = registerFn.call(nativeContext, registration, { signal: controller.signal });
  } catch {
    if (tokenMap.get(definition.name) === token) {
      tokenMap.delete(definition.name);
    }
    return UNSUPPORTED_WEBMCP_HANDLE;
  }

  let disposed = false;
  return {
    isSupported: true,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      controller.abort();
      invokeOptionalCleanup(nativeResult);

      if (tokenMap.get(definition.name) === token) {
        tokenMap.delete(definition.name);
        if (typeof nativeContext.unregisterTool === 'function') {
          nativeContext.unregisterTool(definition.name);
        }
      }
    },
  };
}
