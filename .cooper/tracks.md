# Tracks Registry

All active, planned, and completed Cooper RFCs and implementation tracks are registered below.

---

- [x] **RFC: `@twoboots/sidekick` Architecture & Monorepo Design** (`rfc-sidekick-architecture`)
  - RFC Doc: [.cooper/active/rfc-sidekick-architecture/rfc.md](./active/rfc-sidekick-architecture/rfc.md)
  - Track Breakdown: [.cooper/active/rfc-sidekick-architecture/tracks-breakdown.md](./active/rfc-sidekick-architecture/tracks-breakdown.md)
  - Status: Completed
  - Decomposed Tracks:
    - [x] Track 1: `monorepo-foundation` — Shared TypeScript, Vitest + `@testing-library/vue` + `happy-dom`, Oxlint, Oxfmt, workspace manifests, and CI quality gates.
      - Worktree: Teardown complete
      - Link: [.cooper/active/monorepo-foundation/index.md](./active/monorepo-foundation/index.md)
    - [x] Track 2: `sidekick-core` — `@twoboots/sidekick-core` Zod 4 shared tool contracts (`defineSidekickTools`), unified SSE protocol, A2UI schemas, approval tiers, and interaction modes.
      - Worktree: Teardown complete
      - Link: [.cooper/active/sidekick-core/index.md](./active/sidekick-core/index.md)
    - [x] Track 3: `sidekick-vue` — `@twoboots/sidekick-vue` reactive tool registry, `useSidekickTool` + `useWebMCP` mirroring, `useSidekickContext`, `useSidekickClient`, `useSidekickHotkey`, and `SidekickSurface.vue`.
      - Worktree: Teardown complete
      - Link: [.cooper/active/sidekick-vue/index.md](./active/sidekick-vue/index.md)
    - [x] Track 4: `sidekick-voice` — `@twoboots/sidekick-voice` Deepgram Flux STT/TTS composable (`useSidekickVoice`) with ephemeral JWTs, PTT, hands-free live mode, `EagerEOT`, and native barge-in.
      - Worktree: Teardown complete
      - Link: [.cooper/active/sidekick-voice/index.md](./active/sidekick-voice/index.md)
    - [x] Track 5: `sidekick-playground` — `apps/playground` Vue 3 + Vite interactive demo with mock SSE agent, A2UI catalog, live tool controls, approval cards, and optional voice mode.
      - Worktree: Teardown complete
      - Link: [.cooper/active/sidekick-playground/index.md](./active/sidekick-playground/index.md)

- [x] **Track: GitHub Pages VitePress Documentation Site** (`vitepress-docs`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/vitepress-docs/index.md](./active/vitepress-docs/index.md)
  - Scope: VitePress docs workspace (`@twoboots/sidekick-docs`) with Mermaid diagrams, guides, API reference, CI-verified executable snippets (`docs/snippets/*.spec.ts`), embedded `apps/playground` at `/sidekick/playground/`, and GitHub Pages deploy workflow.

- [x] **Track: Publish Packages as GitHub Release Tarballs** (`release-tarballs`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/release-tarballs/index.md](./active/release-tarballs/index.md)
  - Scope: Release workflow on `v*` tags attaching `core`/`vue`/`voice` tarballs, peerDependencies for `zod` and `@twoboots/sidekick-core`, `files: ["dist"]`, MIT `LICENSE`, package READMEs, tarball verification script, and release install docs.

- [x] **Track: Deepgram Flux TTS Adapter** (`flux-tts`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/flux-tts/index.md](./active/flux-tts/index.md)
  - Scope: Deepgram `speak.v2` direct WebSocket + optional `audioSource` TTS adapter in `@twoboots/sidekick-voice`, sentence-by-sentence streaming from `spoken` deltas, per-turn voice switching (`flux-ross-en` / `flux-sharon-en`), barge-in cancellation, docs, and playground voice toggle.

- [x] **Track: Report Mounted Tools With Client Tool Results** (`tool-result-active-tools`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/tool-result-active-tools/index.md](./active/tool-result-active-tools/index.md)
  - Scope: Optional `activeTools` on `SidekickToolResultRequestSchema`, `nextTick()`-delayed `activeTools` snapshot in `useSidekickClient`, mid-turn mount demo in `apps/playground`, and navigation note in docs (Issue #10).

- [x] **Track: Continue a Turn on the Tool-Result Response Stream** (`tool-result-stream-continuation`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/tool-result-stream-continuation/index.md](./active/tool-result-stream-continuation/index.md)
  - Scope: Consume `text/event-stream` responses from `POST /tool-result` in `useSidekickClient` (with chaining and unified cancellation), preserve `204`/JSON held-open behaviour, and document both server models (Issue #15).

- [x] **Track: Surface `turnId` & Tool Handler `AbortSignal`** (`surface-turn-and-tool-signal`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/surface-turn-and-tool-signal/index.md](./active/surface-turn-and-tool-signal/index.md)
  - Scope: Record creating `turnId` on `A2UISurfaceState`, pass turn `{ signal: AbortSignal }` to client tool handlers and WebMCP calls, and update docs (Issues #17, #18).

- [x] **Track: Keep Text Blocks Apart** (`spoken-text-blocks`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/spoken-text-blocks/index.md](./active/spoken-text-blocks/index.md)
  - Scope: Add `SidekickTurn.blocks`, start a new block after `spoken` `final: true` (including across `/tool-result` continuations), join `text` with `"\n\n"`, and document per-block `final: true` (Issue #20).

- [x] **Track: Keep a Continuation's Ending After a Client Tool** (`continuation-turn-ending`)
  - Worktree: Teardown complete
  - Link: [.cooper/active/continuation-turn-ending/index.md](./active/continuation-turn-ending/index.md)
  - Scope: Prevent trailing `turn_end` (`action_pending`) on earlier streams from overwriting continuation endings, and mark cut-short continuations as `error` in `useSidekickClient` (Issue #22).

- [ ] **Track: Client Error Codes** (`client-error-codes`)
  - Worktree: `.worktrees/client-error-codes`
  - Link: [.cooper/active/client-error-codes/index.md](./active/client-error-codes/index.md)
  - Scope: Export `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError` for all client-raised errors in `useSidekickClient` (including `'continuation_interrupted'`), keeping existing messages, and document in Vue API docs (Issue #24).
