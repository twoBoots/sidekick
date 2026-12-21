# `@twoboots/sidekick`

A headless-first Vue 3.5+ scaffold and framework for embedding an AI sidekick into web applications.

## Core Capabilities

- **A2UI Declarative Rendering**: Stream structured JSON UI updates (`updateComponents`, `updateDataModel`) rendered strictly through a host-supplied, pre-approved component catalog with zero raw HTML/JS execution.
- **Client-Side UI Tool Calling + WebMCP Mirroring**: Register component-lifecycle-scoped UI tools via `useSidekickTool` with Zod 4 runtime argument validation, `z.toJSONSchema()` schema generation, identity-checked `onScopeDispose` cleanup, and progressive-enhancement mirroring to VueUse's `useWebMCP` (`document.modelContext`).
- **Dual Interaction Modes**: Support both ephemeral **Short Commands** (push-to-talk / command bar) and persistent **Long-Lived Conversations** (multi-turn drawer/session) over one unified SSE streaming protocol.
- **Modular Voice Support (Deepgram Flux)** : Optional direct browser-to-Deepgram WebSockets for STT (`/v2/listen`) and TTS (`wss://api.deepgram.com/v2/speak`) authenticated with backend-minted ephemeral JWTs (`["token", jwt]` subprotocol), supporting push-to-talk, hands-free live conversations, sentence-by-sentence TTS streaming with per-turn voice switching (`flux-ross-en`, `flux-sharon-en`), optional server-side `audioSource` synthesis, and instant barge-in.
- **Deterministic 3-Tier Safety & Approval Flow**: Enforce `read`, `confirm`, and `explicit` action tiers where confirmation cards execute deterministically via a host `/action` endpoint rather than re-prompting the LLM.

## Monorepo Layout

| Workspace         | Package                         | Purpose                                                                                                                                                                                            |
| :---------------- | :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/core`   | `@twoboots/sidekick-core`       | Shared Zod 4 tool contracts (`defineSidekickTools`), SSE event protocol, A2UI schemas, approval tiers, and interaction mode types.                                                                 |
| `packages/vue`    | `@twoboots/sidekick-vue`        | Vue 3.5+ headless composables (`useSidekickTool`, `useSidekickToolRegistry`, `useSidekickContext`, `useSidekickClient`, `useSidekickHotkey`), `SidekickSurface.vue`, and cache-invalidation hooks. |
| `packages/voice`  | `@twoboots/sidekick-voice`      | Optional Deepgram Flux STT + TTS browser composable (`useSidekickVoice`) for PTT and hands-free live conversations.                                                                                |
| `apps/playground` | `@twoboots/sidekick-playground` | Minimal Vue 3 + Vite interactive demo showcasing `useSidekickTool`, A2UI catalog rendering, a mock SSE agent, and optional voice mode.                                                             |

## Install from a release

Each `v*` tag publishes prebuilt `.tgz` tarballs to the GitHub Release (no npm registry or auth token required). Add the release URLs to your `package.json` alongside your own `vue` and `zod` (`^4.6.7`) dependencies:

```json
{
  "dependencies": {
    "@twoboots/sidekick-core": "https://github.com/twoBoots/sidekick/releases/download/v0.1.0/twoboots-sidekick-core-0.1.0.tgz",
    "@twoboots/sidekick-vue": "https://github.com/twoBoots/sidekick/releases/download/v0.1.0/twoboots-sidekick-vue-0.1.0.tgz",
    "@twoboots/sidekick-voice": "https://github.com/twoBoots/sidekick/releases/download/v0.1.0/twoboots-sidekick-voice-0.1.0.tgz",
    "vue": "^3.5.0",
    "zod": "^4.6.7"
  }
}
```

## Development Workflow

This repository uses the **Cooper Spec-Driven Development (SDD)** framework with **Troop** worktree isolation. See [`.cooper/index.md`](./.cooper/index.md) and [`AGENTS.md`](./AGENTS.md) for architecture definitions, living specifications, RFCs, and track workflows.
