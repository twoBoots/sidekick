# Implementation Plan: Interactive Playground (`sidekick-playground`)

## Phase 1: Shared Demo Tools, Workspace Store & Deterministic Mock SSE Agent
- [x] Task: Shared Demo Catalog (`tools.ts`), Store (`store.ts`), and Mock SSE Backend (`mockAgent.ts`) (d7fdb25)
  - [x] Sub-task: Verify `'apps/**/*.spec.{ts,tsx}'` in `vitest.config.ts` and write unit tests (`mockAgent.spec.ts`) covering `POST /stream` (navigation, filter, A2UI v1.0, `confirm` & `explicit` `action_required`) and deterministic `POST /action` execution (Red)
  - [x] Sub-task: Implement `tools.ts`, `store.ts`, and `mockAgent.ts` (Green)
  - [x] Sub-task: Refactor & verify tests pass (Refactor)
- [x] Task: Phase 1 Verification & Checkpoint

## Phase 2: A2UI v1.0 Host Catalog, Views, Voice Panel & `App.vue`
- [x] Task: Host A2UI Catalog, TaskBoard/Analytics Views, VoicePanel & SidekickDrawer (04bab05)
  - [x] Sub-task: Write component integration tests (`App.spec.ts`) verifying live tool registration/deregistration on view switch, Short Command execution, A2UI v1.0 surface rendering, and deterministic approval confirmation (Red)
  - [x] Sub-task: Implement `catalog/*`, `TaskBoardView.vue`, `AnalyticsView.vue`, `VoicePanel.vue`, `SidekickDrawer.vue`, and `App.vue` (Green)
  - [x] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test`, `npm run build`, `cooper validate`) (Refactor)
- [x] Task: Phase 2 Verification & Checkpoint
