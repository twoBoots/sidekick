# Technical Design: Interactive Playground (`sidekick-playground`)

Grounded in [rfc-sidekick-architecture/rfc.md](../rfc-sidekick-architecture/rfc.md) and the promoted living specs (`core-protocol`, `vue-runtime`, `voice-flux`).

## Application Layout (`apps/playground/src/`)

| File | Responsibility |
| :--- | :--- |
| `tools.ts` | Shared `defineSidekickTools` catalog (`navigateToView`, `filterTasks`, `createTask`, `archiveCompletedTasks`, `resetWorkspace`) |
| `store.ts` | Lightweight reactive Vue task board & workspace state (`tasks`, `activeView`, `statusFilter`, `lastInvalidatedKeys`) |
| `mockAgent.ts` | Deterministic in-browser `createMockSidekickFetch` implementing `POST /stream` (SSE), `POST /action` (deterministic approval execution), and `POST /tool-result` |
| `catalog/MetricCard.vue`, `catalog/InfoBanner.vue`, `catalog/StackLayout.vue`, `catalog/index.ts` | Host-supplied A2UI v1.0 component catalog passed to `SidekickSurface.vue` |
| `components/TaskBoardView.vue` | View-scoped `useSidekickTool` (`filterTasks`, `createTask`) and `useSidekickContext('board', ...)` |
| `components/AnalyticsView.vue` | Secondary view demonstrating view-scoped tool deregistration on route/view switch |
| `components/VoicePanel.vue` | Optional `useSidekickVoice` demo with simulated Deepgram Flux WebSocket for PTT and Live barge-in |
| `components/SidekickDrawer.vue` | Short Command bar (`Mod+K`), Long-Lived Conversation thread, `SidekickSurface.vue`, 3-tier approval cards, and active-tools inspector |
| `App.vue` | Root shell calling `provideSidekick()`, registering app-shell `navigateToView`, and composing views + Sidekick drawer |

## Verification Strategy
- Add `'apps/**/*.spec.{ts,tsx}'` to `vitest.config.ts` `test.include` (keeping coverage thresholds scoped to `packages/*/src/**/*.ts`) so `apps/playground` tests (`mockAgent.spec.ts`, `App.spec.ts`) run automatically in `CI=true npm test`.
- Verify `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `cooper validate`.
