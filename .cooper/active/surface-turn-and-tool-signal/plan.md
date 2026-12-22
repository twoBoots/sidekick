# Implementation Plan: `surface-turn-and-tool-signal`

## Phase 1: TDD Red Tests
- [x] `packages/vue/src/surface.spec.ts`: Verify `applyA2UIMessageToSurfaces` sets `turnId` on creation and preserves it on later-turn updates.
- [x] `packages/vue/src/registry.spec.ts` & `packages/vue/src/webmcp.spec.ts`: Verify `invokeTool` and `mirrorToolToWebMCP` forward `{ signal }` (defaulting to an unaborted `AbortSignal`).
- [x] `packages/vue/src/useSidekickClient.spec.ts`:
  - Verify `a2ui` surface created in a turn and in a `/tool-result` continuation records that turn's `turnId`, and a later-turn update preserves the original `turnId`.
  - Verify cancelling a turn while a client tool handler is awaiting aborts the handler's `signal` and posts no tool result.
  - Verify a handler completing before cancel sees `signal.aborted === false`.

## Phase 2: Implementation
- [x] Add `turnId?: string` to `A2UISurfaceState` and `applyA2UIMessageToSurfaces` in `packages/vue/src/surface.ts`.
- [x] Add `SidekickToolHandlerContext`, `SidekickToolInvokeOptions`, and `{ signal }` forwarding in `packages/vue/src/registry.ts`, `webmcp.ts`, `useSidekickTool.ts`, and `index.ts`.
- [x] Wire `event.turnId` and `{ signal }` (plus stream-failure abort) in `packages/vue/src/useSidekickClient.ts`.

## Phase 3: Docs & Full Verification
- [x] Document `A2UISurfaceState.turnId` and `{ signal }` handler context in `docs/api/vue.md` and `docs/guide/tools-and-webmcp.md`.
- [x] Run `cooper validate`, `npm run format`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `surface-turn-and-tool-signal`, and open PR closing `#17` and `#18`.
