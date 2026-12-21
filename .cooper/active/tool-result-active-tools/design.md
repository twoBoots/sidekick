# Design: Report Mounted Tools With Client Tool Results

## 1. Core Protocol (`packages/core/src/events.ts`)
Extend `SidekickToolResultRequestSchema`:
```ts
export const SidekickToolResultRequestSchema = z.object({
  turnId: z.string().min(1),
  callId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  result: z.unknown().optional(),
  error: z.string().min(1).optional(),
  activeTools: z.array(z.string()).optional(),
});
```
Because `activeTools` is optional, payloads without it continue to parse identically.

## 2. Vue Client (`packages/vue/src/useSidekickClient.ts`)
In `handleEvent` under `case 'client_tool':`:
```ts
case 'client_tool': {
  const invokeResult = await sidekick.invokeTool(event.toolName, event.args);
  if (event.expectResult === true) {
    await nextTick();
    const payload: SidekickToolResultRequest = {
      turnId: event.turnId,
      callId: event.callId,
      ...(turnSessionId !== undefined ? { sessionId: turnSessionId } : {}),
      ...(invokeResult.ok
        ? { result: invokeResult.result }
        : { error: invokeResult.error.message }),
      activeTools: [...sidekick.activeToolNames.value],
    };
    await dispatchToolResult(payload);
  }
  break;
}
```
Why `await nextTick()`?
When a handler mutates reactive state that mounts or unmounts a child component (e.g. toggling `v-if` or switching a view), Vue flushes DOM/component updates on the next microtask flush. Calling `await nextTick()` after `sidekick.invokeTool(...)` resolves ensures newly mounted components have run `setup()` (calling `useSidekickTool`) and unmounted components have run `onScopeDispose` before `sidekick.activeToolNames.value` is snapshotted.

## 3. Playground Mid-Turn Mount Demo (`apps/playground`)
- Add `highlightMetric` (`scope: 'view'`, `tier: 'read'`, input `{ metric: z.enum(['total', 'todo', 'in_progress', 'done']) }`) to `workspaceTools` in `apps/playground/src/tools.ts`.
- Add `highlightedMetric` ref + `setHighlightedMetric` to `WorkspaceStore` (`apps/playground/src/store.ts`, cleared on `resetWorkspace`).
- Register `highlightMetric` inside `AnalyticsView.vue` via `useSidekickTool`, and visually highlight the matching stat box (`data-highlighted="true"`).
- Update `createMockSidekickFetch` in `apps/playground/src/mockAgent.ts`:
  - Support a pending tool-result waiter map (`Map<string, (req: SidekickToolResultRequest) => void>`) keyed by `${turnId}:${callId}`, cleaned up on abort.
  - When input matches `inspect <metric>` (e.g. `"inspect done"`):
    - If `highlightMetric` is already in `activeNames`, invoke `highlightMetric` directly.
    - Otherwise, if `navigateToView` is in `activeNames`, open a streaming `ReadableStream`, enqueue `turn_start` + `client_tool` (`navigateToView({ view: 'analytics' })`, `expectResult: true`), await the matching `POST /tool-result`, intersect `toolResult.activeTools ?? []` with `workspaceTools.selectActive`, and if `highlightMetric` is now mounted, enqueue `client_tool` (`highlightMetric({ metric })`), `spoken`, and `turn_end` in the same turn.

## 4. Docs (`docs/`)
- Add a short "Mid-turn tool mounting" section in `docs/guide/tools-and-webmcp.md` noting that `useSidekickClient` reports `activeTools` after `nextTick()` and that handlers triggering async navigation (such as Vue Router) should resolve only after the target view has mounted.
- Add `activeTools?` to the `SidekickToolResultRequestSchema` row in `docs/api/core.md`.
