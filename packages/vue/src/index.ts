export const SIDEKICK_VUE_VERSION = '0.6.0';

export {
  createSidekick,
  provideSidekick,
  SIDEKICK_INJECTION_KEY,
  useSidekick,
  useSidekickToolRegistry,
  type CreateSidekickOptions,
  type RegisteredSidekickTool,
  type SidekickContextGetter,
  type SidekickInstance,
  type SidekickToolHandler,
  type SidekickToolHandlerContext,
  type SidekickToolInvokeOptions,
  type SidekickToolInvokeResult,
  type SidekickToolRegistry,
} from './registry.js';

export {
  mirrorToolToWebMCP,
  type MirrorToolToWebMCPOptions,
  type NativeModelContext,
  type WebMCPAdapter,
  type WebMCPAdapterResult,
  type WebMCPMirrorHandle,
  type WebMCPToolRegistration,
} from './webmcp.js';

export { useSidekickTool, type UseSidekickToolOptions } from './useSidekickTool.js';

export { useSidekickContext, type UseSidekickContextOptions } from './useSidekickContext.js';

export {
  useSidekickHotkey,
  type SidekickHotkeyHandler,
  type SidekickHotkeyHandlerOrCallbacks,
  type SidekickHotkeyHoldCallbacks,
  type UseSidekickHotkeyOptions,
} from './useSidekickHotkey.js';

export {
  applyA2UIMessageToSurfaces,
  resolveNodeProps,
  sanitizeProps,
  type A2UISurfaceState,
} from './surface.js';

export { default as SidekickSurface } from './SidekickSurface.vue';

export {
  isSidekickClientError,
  SidekickClientError,
  useSidekickClient,
  type SidekickActionDecision,
  type SidekickClient,
  type SidekickClientErrorCode,
  type SidekickClientStatus,
  type SidekickPendingAction,
  type SidekickPendingActionStatus,
  type SidekickSendOverrides,
  type SidekickTurn,
  type UseSidekickClientOptions,
} from './useSidekickClient.js';
