# Track Proposal: Interactive Playground (`sidekick-playground`)

## Summary

Implement `apps/playground`, a minimal, domain-agnostic Vue 3 + Vite interactive demo showcasing `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` working together end-to-end against a deterministic in-browser mock SSE agent.

## Scope

### In Scope
- Generic **Task Board & Workspace Navigation** demo application (`TaskBoardView.vue`, `AnalyticsView.vue`, `App.vue`).
- Shared `defineSidekickTools` catalog (`tools.ts`) with both app-shell (`scope: 'app'`) and view-scoped (`scope: 'view'`) tools across all three safety tiers (`read`, `confirm`, `explicit`).
- Deterministic in-browser mock SSE backend (`mockAgent.ts`) handling `POST /stream`, `POST /action`, and `POST /tool-result` using real `SidekickEvent` SSE frames and server-side `workspaceTools.selectActive` / `toJSONSchemas`.
- Host-supplied A2UI v1.0 component catalog (`MetricCard`, `InfoBanner`, `StackLayout`) rendered strictly through `SidekickSurface.vue` with `#fallback`.
- Dual-mode Sidekick UI (`SidekickDrawer.vue`): Short Command bar (`Mod+K` via `useSidekickHotkey`) + Long-Lived Conversation drawer, 3-tier deterministic approval cards (`confirm` one-click, `explicit` confirmation phrase), live active-tools inspector, and cache invalidation banner.
- Optional Voice Mode panel (`VoicePanel.vue`) wired to `useSidekickVoice` with a simulated Deepgram Flux transport demonstrating PTT (`ForceEndTurn`), Live mode, and native barge-in without requiring external API keys.
- Vitest tests for `mockAgent` and `App.vue` end-to-end flows.

### Out of Scope
- Live third-party LLM or Deepgram API calls (all demo interactions run deterministically offline via the mock SSE/Flux transports).
- Heavy UI component libraries (keep styling clean, lightweight, and self-contained).
