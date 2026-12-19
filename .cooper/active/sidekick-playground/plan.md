# Implementation Plan: Interactive Playground (`sidekick-playground`)

## Phase 1: Shared Demo Tools, Workspace Store & Deterministic Mock SSE Agent
- [ ] Task: Shared Demo Catalog (`tools.ts`), Store (`store.ts`), and Mock SSE Backend (`mockAgent.ts`)
  - [ ] Sub-task: Include `'apps/**/*.spec.{ts,tsx}'` in `vitest.config.ts` and write unit tests (`mockAgent.spec.ts`) covering `POST /stream` (navigation, filter, A2UI v1.0, `confirm` & `explicit` `action_required`) and deterministic `POST /action` execution (Red)
  - [ ] Sub-task: Implement `tools.ts`, `store.ts`, and `mockAgent.ts` (Green)
  - [ ] Sub-task: Refactor & verify tests pass (Refactor)
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: A2UI v1.0 Host Catalog, Views, Voice Panel & `App.vue`
- [ ] Task: Host A2UI Catalog, TaskBoard/Analytics Views, VoicePanel & SidekickDrawer
  - [ ] Sub-task: Write component integration tests (`App.spec.ts`) verifying live tool registration/deregistration on view switch, Short Command execution, A2UI v1.0 surface rendering, and deterministic approval confirmation (Red)
  - [ ] Sub-task: Implement `catalog/*`, `TaskBoardView.vue`, `AnalyticsView.vue`, `VoicePanel.vue`, `SidekickDrawer.vue`, and `App.vue` (Green)
  - [ ] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test`, `npm run build`, `cooper validate`) (Refactor)
- [ ] Task: Phase 2 Verification & Checkpoint
