# Product Definition: `@twoboots/sidekick`

## Vision

`@twoboots/sidekick` is a generic, headless-first Vue 3.5+ scaffold and framework for web applications that want to embed an AI sidekick directly into their user interface. Host applications bring their own design system, domain logic, and agent backend; Sidekick provides the typed contracts, declarative UI rendering surface, component-lifecycle-scoped UI tool registry, dual-mode streaming client, optional voice I/O, and deterministic action-approval primitives.

## Core Pillars

1. **A2UI (Agent-to-UI) Declarative Rendering**
   - Stream structured JSON UI updates (`updateComponents`, `updateDataModel`) rendered strictly through a host-supplied, pre-approved component catalog.
   - Zero raw HTML, script, or arbitrary component execution — unknown component types are rejected or routed to an explicit host fallback.

2. **Client-Side UI Tool Calling + WebMCP Mirroring**
   - `useSidekickTool` registers live UI controls and always-mounted app-shell navigation/intent tools into a reactive, component-lifecycle-scoped registry.
   - Automatic registration on mount, identity-checked cleanup via `onScopeDispose`, Zod 4 runtime argument validation, and `z.toJSONSchema()` schema generation.
   - Progressive-enhancement mirroring to VueUse's `useWebMCP` (`document.modelContext`) so browser-level agents and embedded sidekicks share one tool definition.

3. **Dual Interaction Modes Over One Protocol**
   - **Short Commands**: Ephemeral push-to-talk or command-bar invocations that execute an action or render a transient result card without polluting persistent chat history.
   - **Long-Lived Conversations**: Persistent multi-turn drawer/session threads with history, streaming responses, and inline interactive surfaces.
   - Both modes share a single unified Server-Sent Events (SSE) streaming protocol.

4. **Modular Voice Support (Deepgram Flux)**
   - Optional `@twoboots/sidekick-voice` package connecting browsers directly to Deepgram WebSockets using short-lived, backend-minted ephemeral JWTs (`["token", jwt]` subprotocol).
   - Supports both **Push-to-Talk (PTT)** (`eot_threshold=1.0` + `ForceEndTurn`) and **Hands-Free Live Conversations** (automatic semantic/acoustic turn detection, `EagerEOT`, persistent Flux TTS conversation memory, and native barge-in).

5. **Deterministic 3-Tier Safety & Approval Flow**
   - Every tool or action declares one of three safety tiers: `read`, `confirm`, or `explicit`.
   - `confirm` and `explicit` actions emit structured `action_required` approval cards that execute deterministically via a host `/action` endpoint rather than re-prompting the LLM.

## Target Users

- **Frontend Engineers** integrating an AI sidekick into an existing Vue 3.5+ application (e.g., task boards, analytics dashboards, interactive canvases, workspace tools) without adopting a rigid chat UI kit.
- **Full-Stack / Platform Teams** sharing Zod 4 tool schemas between browser UI handlers and backend LLM orchestrators without trusting raw client-sent JSON schemas.

## Non-Goals

- Shipping an opinionated visual component library or CSS framework (host apps supply their own component catalog and styling).
- Hosting or running LLM inference directly in this repository (Sidekick defines the wire protocol and client runtime; host backends plug in any LLM provider).
- Coupling to any specific business domain or vertical.
