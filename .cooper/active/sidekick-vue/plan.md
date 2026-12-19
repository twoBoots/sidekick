# Implementation Plan: Vue 3.5+ Headless Runtime (`sidekick-vue`)

## Phase 1: Sidekick Provider, Reactive Tool Registry, WebMCP Mirror, Context & Hotkeys
- [ ] Task: Provider & Reactive Tool/Context Registry (`registry.ts`)
  - [ ] Sub-task: Write colocated unit tests (`registry.spec.ts`) covering `createSidekick`, `provideSidekick`, `useSidekickToolRegistry`, identity-checked `Symbol` cleanup on remount race, Zod 4 runtime argument validation on `invoke`, and lazy context snapshots (Red)
  - [ ] Sub-task: Implement `registry.ts` using `shallowRef` and `Object.hasOwn` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Progressive WebMCP Mirror (`webmcp.ts`), `useSidekickTool.ts`, `useSidekickContext.ts`, and `useSidekickHotkey.ts`
  - [ ] Sub-task: Write colocated unit tests (`webmcp.spec.ts`, `useSidekickTool.spec.ts`, `useSidekickContext.spec.ts`, `useSidekickHotkey.spec.ts`) covering mount/unmount lifecycle, remount race safety, WebMCP mirror + graceful no-op, context cleanup, toggle and hold-to-talk hotkeys (Red)
  - [ ] Sub-task: Implement `webmcp.ts`, `useSidekickTool.ts`, `useSidekickContext.ts`, and `useSidekickHotkey.ts` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: A2UI v1.0 Surface Reducers & `SidekickSurface.vue`
- [ ] Task: Surface Reducers & Prop Sanitization (`surface.ts`) + `SidekickSurface.vue`
  - [ ] Sub-task: Write colocated unit tests (`surface.spec.ts`, `SidekickSurface.spec.ts`) covering `updateComponents`, `updateDataModel` upsert/delete, `deleteSurface`, reactive `{ "@path" }` resolution, `Object.hasOwn` catalog lookup, `#fallback` slot, cycle detection, and HTML/event prop stripping (Red)
  - [ ] Sub-task: Implement `surface.ts` and `SidekickSurface.vue` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 2 Verification & Checkpoint

## Phase 3: Unified SSE Client (`useSidekickClient.ts`) & Barrel Exports
- [ ] Task: Unified Streaming Client (`useSidekickClient.ts`) & Barrel Exports (`index.ts`)
  - [ ] Sub-task: Write colocated unit tests (`useSidekickClient.spec.ts`, `index.spec.ts`) covering `sendCommand` vs `sendMessage`, activeTools-only advertisement, `spoken`/`a2ui`/`client_tool`/`invalidate`/`action_required`/`turn_end`/`error` handling, `expectResult` via `POST /tool-result` and custom `onToolResult`, `cancel()` abort, and deterministic `executeAction` (`POST /action` + cache invalidation) (Red)
  - [ ] Sub-task: Implement `useSidekickClient.ts` and update `index.ts` barrel exports (Green)
  - [ ] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `cooper validate`) (Refactor)
- [ ] Task: Phase 3 Verification & Checkpoint
