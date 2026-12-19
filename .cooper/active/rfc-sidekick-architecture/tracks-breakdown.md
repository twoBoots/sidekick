# Implementation Track Breakdown

Decomposed implementation tracks for `rfc-sidekick-architecture` (`@twoboots/sidekick`), ordered by dependency graph from foundation to interactive playground.

1. **Track 1: `monorepo-foundation`** — Shared TypeScript base config (`tsconfig.base.json`), Vitest workspace config (`@testing-library/vue`, `happy-dom`, `@vitest/coverage-v8` with `>80%` thresholds), Oxlint (`.oxlintrc.json`), Oxfmt (`.oxfmtrc.json`), workspace package manifests, and GitHub Actions CI (`lint`, `format:check`, `typecheck`, `test`, `cooper validate`).
   - Dependencies: None
   - Living Specs Touched: `.cooper/specs/monorepo-foundation/spec.md`

2. **Track 2: `sidekick-core`** — `@twoboots/sidekick-core` package implementing `defineSidekickTools` (Zod 4 schemas + `z.toJSONSchema()` server-side export + scope/tier metadata), unified SSE event protocol (`turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, `error`), A2UI surface/component/data-model/catalog schemas, 3-tier approval contracts (`read`, `confirm`, `explicit`), interaction mode types (`command`, `conversation`), and SSE chunk parser utilities.
   - Dependencies: Track 1 (`monorepo-foundation`)
   - Living Specs Touched: `.cooper/specs/core-protocol/spec.md`

3. **Track 3: `sidekick-vue`** — `@twoboots/sidekick-vue` package implementing `createSidekick` / `provideSidekick`, `useSidekickToolRegistry`, `useSidekickTool` (auto-register on mount, identity-checked `onScopeDispose` cleanup, Zod 4 runtime argument validation, `app` and `view` scopes, progressive `useWebMCP` mirroring), `useSidekickContext`, `useSidekickClient` (unified command + conversation SSE streaming, `client_tool` dispatch, `onInvalidate` hook, deterministic `/action` execution), `useSidekickHotkey`, and `SidekickSurface.vue` (strict host-catalog A2UI renderer with cycle protection and reactive data binding).
   - Dependencies: Track 2 (`sidekick-core`)
   - Living Specs Touched: `.cooper/specs/vue-runtime/spec.md`

4. **Track 4: `sidekick-voice`** — `@twoboots/sidekick-voice` package implementing `useSidekickVoice` with backend-minted ephemeral JWT WebSocket handshake (`['token', jwt]` subprotocol), explicit voice FSM (`idle`, `connecting`, `listening`, `processing`, `speaking`, `error`), Push-to-Talk mode (`eot_threshold=1.0` + `ForceEndTurn`), Hands-Free Live Conversation mode (automatic turn detection, `EagerEOT` speculative cancellation, persistent Flux TTS conversation memory, native barge-in), and clean Web Audio capture/playback teardown.
   - Dependencies: Track 2 (`sidekick-core`), Track 3 (`sidekick-vue`)
   - Living Specs Touched: `.cooper/specs/voice-flux/spec.md`

5. **Track 5: `sidekick-playground`** — `apps/playground` Vue 3 + Vite interactive demo showcasing a generic task board & workspace navigation app with app-shell and view-scoped `useSidekickTool` controls, a host A2UI component catalog rendered via `SidekickSurface.vue`, a deterministic mock SSE agent supporting Short Commands and Long-Lived Conversations, 3-tier approval cards (`read`, `confirm`, `explicit`), cache invalidation feedback, and an optional voice mode panel.
   - Dependencies: Track 3 (`sidekick-vue`), Track 4 (`sidekick-voice`)
   - Living Specs Touched: `.cooper/specs/playground-demo/spec.md`
