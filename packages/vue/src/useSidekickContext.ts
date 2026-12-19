import { getCurrentScope, onScopeDispose } from 'vue';
import { useSidekick, type SidekickContextGetter, type SidekickInstance } from './registry.js';

/**
 * Options for `useSidekickContext`.
 */
export interface UseSidekickContextOptions {
  readonly sidekick?: SidekickInstance;
}

/**
 * Registers a lazy context slice in the active `SidekickInstance` and performs
 * identity-checked cleanup on `onScopeDispose`.
 */
export function useSidekickContext(
  key: string,
  getter: SidekickContextGetter,
  options?: UseSidekickContextOptions,
): () => void {
  const sidekick = options?.sidekick ?? useSidekick();
  const unregister = sidekick.registerContext(key, getter);

  let disposed = false;
  function cleanup(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    unregister();
  }

  if (getCurrentScope() !== undefined) {
    onScopeDispose(cleanup);
  }

  return cleanup;
}
