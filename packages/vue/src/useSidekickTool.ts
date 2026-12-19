import type { SidekickToolDefinition, SidekickToolInput } from '@twoboots/sidekick-core';
import { getCurrentScope, onScopeDispose } from 'vue';
import { useSidekick, type SidekickInstance } from './registry.js';
import { mirrorToolToWebMCP, type WebMCPAdapter } from './webmcp.js';

/**
 * Options for `useSidekickTool`.
 */
export interface UseSidekickToolOptions {
  readonly mirrorWebMCP?: boolean;
  readonly webMCPAdapter?: WebMCPAdapter;
  readonly sidekick?: SidekickInstance;
}

/**
 * Registers a typed Sidekick client tool for the active Vue component/effect scope,
 * progressively mirrors it to WebMCP by default (`mirrorWebMCP !== false`),
 * and performs identity-checked cleanup on `onScopeDispose`.
 */
export function useSidekickTool<T extends SidekickToolDefinition>(
  toolDef: T,
  handler: (args: SidekickToolInput<T>) => unknown | Promise<unknown>,
  options?: UseSidekickToolOptions,
): () => void {
  const sidekick = options?.sidekick ?? useSidekick();
  const unregisterTool = sidekick.registerTool(toolDef, handler);

  const shouldMirror = options?.mirrorWebMCP !== false;
  const webMcpHandle = shouldMirror
    ? mirrorToolToWebMCP(toolDef, handler, {
        webMCPAdapter: options?.webMCPAdapter ?? sidekick.webMCPAdapter,
      })
    : undefined;

  let disposed = false;
  function cleanup(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    unregisterTool();
    webMcpHandle?.dispose();
  }

  if (getCurrentScope() !== undefined) {
    onScopeDispose(cleanup);
  }

  return cleanup;
}
