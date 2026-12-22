# Proposal: Surface `turnId` & Tool Handler `AbortSignal`

## Problem
1. **A2UI surface provenance (#17)**: `a2ui` SSE events carry `turnId`, but `useSidekickClient` drops it when calling `applyA2UIMessageToSurfaces`, so `A2UISurfaceState` has no `turnId`. Hosts rendering a conversation cannot attach a surface card to the turn that created it.
2. **Client tool cancellation (#18)**: `SidekickToolHandler` only receives parsed arguments (`args`). When a turn is cancelled or its stream fails while an async handler is running (for example awaiting navigation or animation), the handler has no `AbortSignal` to observe cancellation.

## Proposed Change
1. **`A2UISurfaceState.turnId` (`packages/vue/src/surface.ts`, `useSidekickClient.ts`)**:
   - Add optional `readonly turnId?: string` to `A2UISurfaceState`.
   - Accept optional `turnId?: string` on `applyA2UIMessageToSurfaces`, setting `turnId` when a surface is first created and preserving `existing.turnId` on subsequent `updateComponents` / `updateDataModel` updates from later turns.
   - Pass `event.turnId` from `useSidekickClient`'s `a2ui` event handler (including continuation streams).
2. **Handler `{ signal: AbortSignal }` (`packages/vue/src/registry.ts`, `useSidekickClient.ts`, `webmcp.ts`, `useSidekickTool.ts`)**:
   - Pass `{ signal: AbortSignal }` as the second argument (`SidekickToolHandlerContext`) to `SidekickToolHandler` (existing one-argument handlers remain compatible).
   - Accept optional `options?: SidekickToolInvokeOptions` (`{ signal?: AbortSignal }`) on `invokeTool` / `invoke`, defaulting to a fresh un-aborted `AbortController().signal`.
   - Pass the active turn's `AbortSignal` from `useSidekickClient`, aborting it on `cancel()`, scope disposal, or stream failure, and never posting a tool result for a cancelled turn.
   - Forward `context?.signal` in `mirrorToolToWebMCP`'s `execute` wrapper.
3. **Docs (`docs/`)**:
   - Document `A2UISurfaceState.turnId` and `SidekickToolHandler` `{ signal }` in `docs/api/vue.md` and `docs/guide/tools-and-webmcp.md`.
