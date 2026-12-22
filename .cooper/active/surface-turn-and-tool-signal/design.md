# Design: Surface `turnId` & Tool Handler `AbortSignal`

## 1. Surface Provenance (`packages/vue/src/surface.ts`)
- Extend `A2UISurfaceState` with `readonly turnId?: string;`.
- Update `applyA2UIMessageToSurfaces(surfaces, message, turnId?: string)`:
  - On `updateComponents` and `updateDataModel`, compute `const resolvedTurnId = existing?.turnId ?? turnId;` and attach `...(resolvedTurnId !== undefined ? { turnId: resolvedTurnId } : {})` to `nextSurface`.
  - On `deleteSurface`, keep existing delete behaviour unchanged.
- In `useSidekickClient.ts`, pass `event.turnId` to `applyA2UIMessageToSurfaces(surfaces.value, event.message, event.turnId)`.

## 2. Tool Handler Abort Signal (`packages/vue/src/registry.ts`, `webmcp.ts`, `useSidekickTool.ts`, `useSidekickClient.ts`)
- Export `SidekickToolHandlerContext = { readonly signal: AbortSignal }` and `SidekickToolInvokeOptions = { readonly signal?: AbortSignal }`.
- Update `SidekickToolHandler<T>` to `(args: SidekickToolInput<T>, context: SidekickToolHandlerContext) => unknown | Promise<unknown>`.
- Update `invokeTool(toolName, rawArgs, options?)` to pass `{ signal: options?.signal ?? new AbortController().signal }` to `entry.handler(parsed.data, { signal })`.
- Update `useSidekickClient.ts`:
  - Pass `{ signal }` to `sidekick.invokeTool(event.toolName, event.args, { signal })`.
  - In `runTurn`'s `catch (error)` block, abort `controller` on non-abort stream failures so any in-flight tool handler signal is also aborted.
  - Keep existing guard `if (signal.aborted) break;` so cancelled turns never post a tool result.
- Update `mirrorToolToWebMCP` in `webmcp.ts` so `execute(rawInput, context)` passes `{ signal: context?.signal ?? new AbortController().signal }` to `handler`.
- Update `useSidekickTool` parameter type to `SidekickToolHandler<T>`.
