# Implementation Plan: `tool-result-active-tools`

## Phase 1: Core Protocol (`@twoboots/sidekick-core`)
- [x] Write failing unit tests in `packages/core/src/events.spec.ts` verifying `SidekickToolResultRequestSchema` parses both with and without `activeTools` and rejects non-string entries.
- [x] Add `activeTools: z.array(z.string()).optional()` to `SidekickToolResultRequestSchema` in `packages/core/src/events.ts`.
- [x] Verify core tests pass.

## Phase 2: Vue Client (`@twoboots/sidekick-vue`)
- [x] Write failing unit tests in `packages/vue/src/useSidekickClient.spec.ts` covering:
  - A handler that mounts a component registering tool B produces a tool result whose `activeTools` includes B.
  - A handler that unmounts a component owning tool C produces a tool result whose `activeTools` excludes C.
- [x] Update `packages/vue/src/useSidekickClient.ts` to `await nextTick()` after `sidekick.invokeTool(...)` resolves and attach `activeTools: [...sidekick.activeToolNames.value]`.
- [x] Verify vue tests pass.

## Phase 3: Playground Mid-Turn Mount Demo (`apps/playground`)
- [x] Add `highlightMetric` to `apps/playground/src/tools.ts`, `highlightedMetric` state to `apps/playground/src/store.ts`, and `useSidekickTool(workspaceTools.tools.highlightMetric, ...)` + highlight styling to `apps/playground/src/components/AnalyticsView.vue`.
- [x] Update `apps/playground/src/mockAgent.ts` to support mid-turn `POST /tool-result` continuation on `"inspect <metric>"` and invoke `highlightMetric` in the same turn once it appears in `activeTools`.
- [x] Update `apps/playground/src/components/SidekickDrawer.vue` placeholder hint to mention `inspect done`.
- [x] Add unit & integration tests in `apps/playground/src/mockAgent.spec.ts` and `apps/playground/src/App.spec.ts`.

## Phase 4: Docs & Full Verification
- [x] Add the mid-turn navigation note in `docs/guide/tools-and-webmcp.md` (in `speak-like-me` voice) and update `docs/api/core.md`.
- [x] Run `cooper validate`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `tool-result-active-tools`, and open a PR closing `#10`.
