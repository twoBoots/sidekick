# Implementation Plan: Vue 3.5+ Headless Runtime (`sidekick-vue`)

## Phase 1: Sidekick Provider, Reactive Tool Registry, WebMCP Mirror, Context & Hotkeys
- [x] Task: Provider & Reactive Tool/Context Registry (`registry.ts`) (08eb744)
  - [x] Sub-task: Write colocated unit tests (`registry.spec.ts`) covering `createSidekick`, `provideSidekick`, `useSidekickToolRegistry`, identity-checked `Symbol` cleanup on remount race, Zod 4 runtime argument validation on `invoke`, and lazy context snapshots (Red)
  - [x] Sub-task: Implement `registry.ts` using `shallowRef` and `Object.hasOwn` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: Progressive WebMCP Mirror (`webmcp.ts`), `useSidekickTool.ts`, `useSidekickContext.ts`, and `useSidekickHotkey.ts` (08eb744)
  - [x] Sub-task: Write colocated unit tests (`webmcp.spec.ts`, `useSidekickTool.spec.ts`, `useSidekickContext.spec.ts`, `useSidekickHotkey.spec.ts`) covering mount/unmount lifecycle, remount race safety, WebMCP mirror + graceful no-op, context cleanup, toggle and hold-to-talk hotkeys (Red)
  - [x] Sub-task: Implement `webmcp.ts`, `useSidekickTool.ts`, `useSidekickContext.ts`, and `useSidekickHotkey.ts` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: Phase 1 Verification & Checkpoint

## Phase 2: A2UI v1.0 Surface Reducers & `SidekickSurface.vue`
- [x] Task: Surface Reducers & Prop Sanitization (`surface.ts`) + `SidekickSurface.vue` (c1fdbf1)
  - [x] Sub-task: Write colocated unit tests (`surface.spec.ts`, `SidekickSurface.spec.ts`) covering `updateComponents`, `updateDataModel` upsert/delete, `deleteSurface`, reactive `{ "@path" }` resolution, `Object.hasOwn` catalog lookup, `#fallback` slot, cycle detection, and HTML/event prop stripping (Red)
  - [x] Sub-task: Implement `surface.ts` and `SidekickSurface.vue` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: Phase 2 Verification & Checkpoint

## Phase 3: Unified SSE Client (`useSidekickClient.ts`) & Barrel Exports
- [x] Task: Unified Streaming Client (`useSidekickClient.ts`) & Barrel Exports (`index.ts`) (2607936)
  - [x] Sub-task: Write colocated unit tests (`useSidekickClient.spec.ts`, `index.spec.ts`) covering `sendCommand` vs `sendMessage`, activeTools-only advertisement, `spoken`/`a2ui`/`client_tool`/`invalidate`/`action_required`/`turn_end`/`error` handling, `expectResult` via `POST /tool-result` and custom `onToolResult`, `cancel()` abort, and deterministic `executeAction` (`POST /action` + cache invalidation) (Red)
  - [x] Sub-task: Implement `useSidekickClient.ts` and update `index.ts` barrel exports (Green)
  - [x] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `cooper validate`) (Refactor)
- [x] Task: Phase 3 Verification & Checkpoint
