# RFC: `@twoboots/sidekick` Architecture & Monorepo Design

- **RFC ID**: `rfc-sidekick-architecture`
- **Author**: Cooper System Architect
- **Status**: In Review (Draft)
- **Created**: 2026-12-19

---

## 1. Summary & Motivation

Modern web applications increasingly embed AI assistants alongside complex interactive UIs (task boards, workspace dashboards, document editors, interactive canvases). Existing chat-widget kits typically force teams into one of two poor trade-offs:

1. **Opaque iframe/chat-bubble widgets** that cannot observe live view state, cannot safely invoke UI controls, and force users to copy-paste between chat and the app.
2. **Ad-hoc custom LLM integrations** that re-invent streaming protocols, render unsafe markdown/HTML, trust untrusted client-sent tool schemas, or re-prompt the LLM to execute destructive confirmations.

`@twoboots/sidekick` solves this by providing a **headless-first, Vue 3.5+ scaffold and framework** split into clean, composable packages:

- **`@twoboots/sidekick-core`**: Zero-framework Zod 4 contracts for shared client tools, unified SSE streaming events, declarative A2UI rendering, interaction modes, and 3-tier action approvals.
- **`@twoboots/sidekick-vue`**: Reactive Vue 3.5+ composables (`useSidekickTool`, `useSidekickToolRegistry`, `useSidekickContext`, `useSidekickClient`, `useSidekickHotkey`), progressive WebMCP mirroring via VueUse's `useWebMCP`, cache-invalidation hooks, and the strict catalog-only `SidekickSurface.vue` renderer.
- **`@twoboots/sidekick-voice`**: Optional Deepgram Flux STT + TTS browser composable (`useSidekickVoice`) supporting both push-to-talk (PTT) and hands-free live conversations over direct browser-to-Deepgram WebSockets authenticated with backend-minted ephemeral JWTs.
- **`apps/playground`**: A domain-agnostic Vue 3 + Vite interactive demo (task board + workspace navigation) showcasing every capability end-to-end with a mock SSE agent.

---

## 2. Architecture & Detailed Design

### 2.1 Monorepo Topology & Package Dependency Graph

The repository uses **npm workspaces** (`packages/*`, `apps/*`), ESM-only (`"type": "module"`), TypeScript (`strict: true`), Vitest + `@testing-library/vue` + `happy-dom`, Oxlint, and Oxfmt.

```mermaid
flowchart TD
    Core["@twoboots/sidekick-core\n(Zod 4 contracts, SSE, A2UI, Approval Tiers)"]
    Vue["@twoboots/sidekick-vue\n(Composables, Registry, WebMCP Mirror, SidekickSurface)"]
    Voice["@twoboots/sidekick-voice\n(Deepgram Flux STT/TTS, PTT & Live FSM)"]
    Playground["apps/playground\n(Vue 3 + Vite Demo & Mock SSE Agent)"]
    HostBackend["Host App Backend\n(LLM Orchestrator, /stream, /action, /voice/token)"]
    HostFrontend["Host App Frontend\n(Vue 3.5+ App & Component Catalog)"]

    Vue --> Core
    Voice --> Core
    Playground --> Core
    Playground --> Vue
    Playground --> Voice

    HostBackend -. "imports shared tool contracts" .-> Core
    HostFrontend -. "imports composables & catalog renderer" .-> Vue
    HostFrontend -. "optional voice I/O" .-> Voice
```

#### Dependency Rules
- **`@twoboots/sidekick-core`** has **zero Vue, DOM, or Node-only dependencies** (depends only on `zod@^4`). It runs identically in browsers, Node.js, Deno, Bun, and edge runtimes so host backends can import the exact same tool definitions.
- **`@twoboots/sidekick-vue`** depends on `@twoboots/sidekick-core` with `vue@^3.5.0` as a peer dependency and `@vueuse/core` as an optional peer dependency (used for progressive `useWebMCP` mirroring when installed).
- **`@twoboots/sidekick-voice`** depends on `@twoboots/sidekick-core` with `vue@^3.5.0` as a peer dependency. It is completely optional — apps that do not need voice pay zero bundle cost.
- **`apps/playground`** is private (`"private": true`) and exercises all three workspace packages against a realistic mock SSE backend.

#### Build Strategy
- **`@twoboots/sidekick-core` & `@twoboots/sidekick-voice`**: Built with pure `tsc` (matching `carve`, zero bundler overhead, clean ESM + `.d.ts` output).
- **`@twoboots/sidekick-vue`**: Built with Vite library mode + `vue-tsc` / `vite-plugin-dts` to compile `SidekickSurface.vue` SFCs alongside composable ESM exports and declarations.

---

### 2.2 `@twoboots/sidekick-core` Protocol & Contract Design

#### 2.2.1 Shared Tool Contracts (`defineSidekickTools`)

A core security invariant of Sidekick is **never trusting raw JSON schemas sent from the browser**. If a malicious or compromised client could submit arbitrary tool schemas or descriptions to the backend, it could inject instructions into the LLM's system/tool prompt.

Instead, host applications author a **shared tool catalog** (e.g., `packages/shared-tools` in their own monorepo) using `defineSidekickTools` from `@twoboots/sidekick-core`:

```ts
import { z } from 'zod';
import { defineSidekickTools } from '@twoboots/sidekick-core';

export const workspaceTools = defineSidekickTools({
  navigateToView: {
    description: 'Navigate to a top-level workspace view.',
    scope: 'app',
    tier: 'read',
    input: z.object({
      view: z.enum(['board', 'analytics', 'settings']),
    }),
  },
  filterTaskBoard: {
    description: 'Filter visible tasks on the active task board.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['todo', 'in_progress', 'done']).optional(),
      assignee: z.string().optional(),
      query: z.string().max(120).optional(),
    }),
  },
  archiveCompletedTasks: {
    description: 'Archive all completed tasks in the active project.',
    scope: 'view',
    tier: 'confirm',
    input: z.object({
      projectId: z.string().min(1),
    }),
  },
});
```

**How Frontend & Backend Share Contracts Safely:**
1. **Frontend**: Passes `workspaceTools.filterTaskBoard` into `useSidekickTool(workspaceTools.filterTaskBoard, handler)`. When sending a request to the backend, the client sends **only the list of currently active tool names** (`activeTools: ['navigateToView', 'filterTaskBoard']`) plus sanitized `context` snapshots — never raw schemas or descriptions.
2. **Backend**: Imports the same `workspaceTools` module, intersects `request.activeTools` with its canonical catalog (dropping any unknown tool names), and calls `workspaceTools.toJSONSchemas(activeNames)` (powered by Zod 4's native `z.toJSONSchema()`) to supply trusted tool definitions to the LLM.
3. **Both Sides Validate**: The backend validates LLM-generated tool arguments against the canonical Zod schema before emitting a `client_tool` SSE event, and the browser re-validates arguments with `.safeParse()` before executing the UI handler.

#### 2.2.2 Interaction Modes & Unified Request Envelope

Both **Short Commands** and **Long-Lived Conversations** use the same streaming endpoint (`POST /stream`, configurable):

```ts
export const SidekickModeSchema = z.enum(['command', 'conversation']);

export const SidekickStreamRequestSchema = z.object({
  mode: SidekickModeSchema,
  sessionId: z.string().min(1).optional(), // required for 'conversation'; ephemeral/omitted for 'command'
  turnId: z.string().min(1),
  input: z.string().min(1),
  activeTools: z.array(z.string()),
  context: z.record(z.string(), z.unknown()).default({}),
});
```

- **Short Command (`mode: 'command'`)**: Ephemeral single-turn request (from PTT or command bar). Does not append to persistent conversation history; renders transient spoken feedback, executes UI tools, or displays a dismissible A2UI / approval card.
- **Long-Lived Conversation (`mode: 'conversation'`)**: Persistent multi-turn thread keyed by `sessionId`. Accumulates message history, inline A2UI surfaces, and approval cards inside a sidekick drawer or panel.

#### 2.2.3 Unified SSE Event Protocol

The backend streams Server-Sent Events (`text/event-stream`) where each `data:` payload conforms to `SidekickEventSchema`, a Zod 4 discriminated union keyed on `type`:

| Event `type` | Purpose | Key Payload Fields |
| :--- | :--- | :--- |
| `turn_start` | Signals beginning of a turn | `turnId`, `sessionId?`, `mode` |
| `spoken` | Streaming assistant text / speech chunk | `turnId`, `delta`, `final: boolean` |
| `a2ui` | Declarative A2UI v1.0 UI surface mutation | `turnId`, `message` (`version: "1.0"`, `updateComponents` \| `updateDataModel` \| `deleteSurface`) |
| `client_tool` | Invoke a registered browser UI tool | `turnId`, `callId`, `toolName`, `args: Record<string, unknown>`, `expectResult?: boolean` |
| `invalidate` | Instruct host app to refresh cached data | `turnId`, `keys: string[]` |
| `action_required` | Request deterministic user approval (`confirm` / `explicit`) | `turnId`, `actionId`, `tier` (`confirm` \| `explicit`), `title`, `summary`, `details?`, `confirmationPhrase?`, `expiresAt` |
| `turn_end` | Signals normal turn completion | `turnId`, `finishReason` (`stop` \| `action_pending` \| `cancelled`) |
| `error` | Structured protocol or execution error | `turnId?`, `code`, `message`, `retryable: boolean` |

#### 2.2.4 A2UI v1.0 Message & Catalog Schemas

Sidekick aligns strictly with the **A2UI v1.0 specification**, separating **component structure** (`updateComponents`) from **reactive state** (`updateDataModel`) so agents can stream layout once and patch live values incrementally:

- **Envelope & Operations (`version: "1.0"`)**:
  - `updateComponents`: `{ surfaceId, components: A2UIComponentNode[] }`
  - `updateDataModel`: `{ surfaceId, path?: string, value: unknown }` — RFC 6901 JSON Pointer upsert semantics (intermediate objects created automatically; omitting `path` or passing `"/"` replaces the root model; `value: null` deletes the key at `path`).
  - `deleteSurface`: `{ surfaceId }`
- **Component Node (`A2UIComponentNodeSchema`)**:
  - `id: string` — unique node identifier within the surface
  - `component: string` — key into the host-supplied component catalog (e.g., `'StatCard'`, `'TaskList'`, `'ChartPanel'`)
  - Flat serializable component properties (`...props`), where dynamic values use A2UI v1.0 `DataBinding` objects (`{ "@path": "/json/pointer" }`) resolved reactively against the surface's `dataModel`
  - `children?: string[]` — ordered child node IDs
- **Catalog Manifest (`A2UICatalogSchema`)**:
  - Optional Zod-backed prop schemas per catalog component name so both backend prompts and frontend rendering can validate props strictly before mounting.

#### 2.2.5 Approval Tier Contracts

Every action carries one of three tiers (`SidekickApprovalTierSchema = z.enum(['read', 'confirm', 'explicit'])`):

- **`read`**: Non-mutating queries and safe local UI controls (filtering, sorting, navigating). Executes immediately with zero confirmation friction.
- **`confirm`**: Reversible or moderate-impact state mutations (e.g., archiving completed tasks, assigning an owner). Emits `action_required` with `tier: 'confirm'`; user clicks a single Confirm button.
- **`explicit`**: High-impact or irreversible operations (e.g., deleting a workspace, revoking API credentials). Emits `action_required` with `tier: 'explicit'` and an optional `confirmationPhrase` or explicit acknowledgement checkbox that the user must satisfy before submission.

---

### 2.3 `@twoboots/sidekick-vue` Composable APIs

#### 2.3.1 Provider & Reactive Tool Registry (`useSidekickToolRegistry`)

Host apps initialize a Sidekick instance at the app root via `provideSidekick(config)` (or Vue plugin `createSidekick(config)`), which creates a reactive tool registry backed by `shallowRef<ReadonlyMap<string, RegisteredSidekickTool>>`.

- `useSidekickToolRegistry()` exposes:
  - `tools`: `ComputedRef<ReadonlyMap<string, RegisteredSidekickTool>>`
  - `activeToolNames`: `ComputedRef<string[]>`
  - `register(entry)`: registers a tool with a unique `symbol` ownership token and returns an identity-checked `unregister()` function.
  - `invoke(toolName, rawArgs)`: looks up the registered handler, validates `rawArgs` with the tool's Zod 4 schema (`safeParse`), invokes the handler, and returns a typed `SidekickToolResult`.

#### 2.3.2 `useSidekickTool` + WebMCP Mirroring

```ts
useSidekickTool(
  workspaceTools.filterTaskBoard,
  async (args) => {
    // `args` is fully typed via z.infer<typeof workspaceTools.filterTaskBoard.input>
    boardStore.setFilter(args);
    return { applied: true };
  },
  { mirrorWebMCP: true },
);
```

**Lifecycle & Race-Safety Semantics:**
1. Registers immediately during setup/mount with a unique `const token = Symbol(tool.name)`.
2. If another component instance mounts with the same tool name (e.g., during an animated Vue Router transition where the new view mounts before the old view unmounts), the new registration replaces the map entry with its own `token`.
3. In `onScopeDispose`, cleanup checks `registry.get(name)?.token === token` before deleting — guaranteeing an unmounting view never clobbers a newly mounted view's tool.
4. Supports both **app-shell scope** (`scope: 'app'`, registered in `App.vue` / layout shell for navigation and global intents) and **view scope** (`scope: 'view'`, registered in active route/panel components).

**Progressive WebMCP Mirroring (`useWebMCP`):**
- `@vueuse/core` is declared as an **optional peer dependency** of `@twoboots/sidekick-vue`.
- When `mirrorWebMCP` is enabled (default `true`), `useSidekickTool` mirrors the registration through a progressive-enhancement adapter to VueUse's `useWebMCP` (`document.modelContext`), converting the Zod 4 input schema via `z.toJSONSchema()`.
- If `@vueuse/core` is not installed, `document.modelContext` is unavailable, or SSR is active, the mirror is a safe, zero-error no-op.
- WebMCP teardown is bound to the same `onScopeDispose` lifecycle so browser-level agent tool lists stay synchronized with active Vue views.

#### 2.3.3 `useSidekickContext`

Components contribute structured, reactive context slices (e.g., active route, selected task IDs, current workspace ID):

```ts
useSidekickContext('activeBoard', () => ({
  boardId: route.params.id,
  selectedTaskIds: selection.value,
}));
```

- Automatically cleans up its slice on `onScopeDispose` (also identity-checked).
- Evaluates getters lazily when constructing a stream request so reactive updates do not trigger unnecessary work between turns.

#### 2.3.4 `useSidekickClient`

Unified streaming client composable supporting both `'command'` and `'conversation'` modes:

- `sendCommand(input, overrides?)`: executes an ephemeral `mode: 'command'` turn.
- `sendMessage(input, overrides?)`: appends to a persistent `mode: 'conversation'` session (creating a `sessionId` if needed).
- `cancel()`: aborts the active `fetch` SSE stream via `AbortController`.
- `executeAction(actionId, payload)`: submits a deterministic `POST /action` request for a pending `action_required` card (never re-prompts the LLM), updates the card state (`pending` -> `executing` -> `completed` | `rejected` | `failed`), and triggers cache invalidation if the response includes `invalidate` keys.
- Reactive state refs: `status` (`idle` | `streaming` | `error`), `turns`, `surfaces` (map of `surfaceId -> A2UISurfaceState`), `pendingActions`, `lastError`.
- **Automatic Event Dispatch**:
  - `spoken` -> appends to active turn transcript.
  - `a2ui` -> patches `surfaces` reactive state.
  - `client_tool` -> invokes `registry.invoke(toolName, args)` and, if `expectResult` is true, dispatches the result via a configurable `onToolResult` transport hook or defaults to `POST /tool-result` (`{ turnId, callId, result }`).
  - `invalidate` -> invokes host-configured `onInvalidate(keys: string[])` callback (e.g., wiring directly into TanStack Query `queryClient.invalidateQueries` or Pinia store refreshes).
  - `action_required` -> adds a pending approval entry to `pendingActions`.

#### 2.3.5 `useSidekickHotkey`

SSR-safe keyboard shortcut composable supporting:
- **Toggle shortcuts** (e.g., `Mod+K` to open a command bar).
- **Hold-to-talk shortcuts** (`onPress` / `onRelease` on keydown/keyup, ignoring repeated keydown events and editable inputs unless configured) for seamless PTT integration with `@twoboots/sidekick-voice`.

#### 2.3.6 `SidekickSurface.vue`

Headless declarative A2UI renderer:

```vue
<SidekickSurface
  :surface="surfaces.get('board-summary')"
  :catalog="myCatalog"
  @action="handleSurfaceAction"
>
  <template #fallback="{ node }">
    <!-- Optional host fallback for unknown component types -->
  </template>
</SidekickSurface>
```

- Looks up `catalog[node.component]` strictly via `Object.hasOwn(catalog, node.component)` (preventing prototype-chain lookups like `constructor` or `__proto__`).
- Resolves A2UI v1.0 `{ "@path": "/json/pointer" }` bindings against `surface.dataModel` reactively.
- Recursively renders `node.children` by ID with cycle detection (visited `Set<string>`) to prevent infinite recursion from malformed payloads.
- Never uses `v-html`, never passes raw strings to `<component :is="...">`, and strips forbidden event/HTML injection keys (`innerHTML`, `outerHTML`, `on*` string handlers).

---

### 2.4 `@twoboots/sidekick-voice` Deepgram Flux Integration

`@twoboots/sidekick-voice` provides `useSidekickVoice(options)` for optional browser voice I/O using Deepgram Flux over direct browser-to-Deepgram WebSockets.

#### 2.4.1 Ephemeral JWT Handshake

```mermaid
sequenceDiagram
    participant Browser as Browser (@twoboots/sidekick-voice)
    participant Backend as Host Backend (/voice/token)
    participant Deepgram as Deepgram Flux WS (STT / TTS)

    Browser->>Backend: POST /voice/token (authenticated session)
    Backend->>Deepgram: Mint short-lived ephemeral JWT (TTL ~30-60s)
    Deepgram-->>Backend: { jwt, expiresAt }
    Backend-->>Browser: { jwt, expiresAt }
    Browser->>Deepgram: new WebSocket(url, ['token', jwt])
    Deepgram-->>Browser: 101 Switching Protocols
```

- Long-lived Deepgram API keys **never** leave the host backend.
- Ephemeral JWTs are passed exclusively via the WebSocket subprotocol (`['token', jwt]`), never in URL query strings (avoiding proxy/browser history leaks), and are never persisted to `localStorage` or logged.

#### 2.4.2 Voice Finite State Machine (PTT vs. Hands-Free Live)

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> connecting : start(mode)
    connecting --> listening : ws open + mic ready
    connecting --> error : token/ws/mic failure
    listening --> processing : PTT ForceEndTurn OR Live Final EOT
    listening --> processing : Live EagerEOT (speculative)
    processing --> listening : EagerEOT cancelled (user resumed speech)
    processing --> speaking : TTS audio stream starts
    processing --> idle : PTT turn finished (no TTS)
    speaking --> listening : Live barge-in OR TTS complete (Live)
    speaking --> idle : TTS complete (PTT)
    listening --> idle : stop()
    processing --> idle : stop()
    speaking --> idle : stop()
    error --> idle : reset()
```

#### 2.4.3 Push-to-Talk (PTT) Mode
- Configures Flux STT with `eot_threshold=1.0` so natural mid-sentence pauses never prematurely end the user's turn.
- On hotkey/button release, sends `ForceEndTurn` over the Flux WebSocket, waits for the final transcript, dispatches a `mode: 'command'` request via `useSidekickClient`, and returns cleanly to `idle` once complete.

#### 2.4.4 Hands-Free Live Conversation Mode
- Uses Flux's automatic semantic + acoustic turn detection.
- Supports **`EagerEOT`**: when Flux emits an eager end-of-turn signal, the client may begin speculative agent processing; if the user resumes speaking before final EOT, the in-flight `AbortController` cancels the speculative request seamlessly.
- Maintains persistent Flux TTS conversation memory across turns within the live session.
- **Native Barge-In**: while in `speaking`, the microphone stream remains monitored. On speech-onset detection from Flux, `useSidekickVoice` immediately flushes the `AudioContext` playback queue, aborts the active TTS/agent stream, and transitions back to `listening` within milliseconds.

---

### 2.5 Security & 3-Tier Approval Model

| Threat Vector | Mitigation in `@twoboots/sidekick` |
| :--- | :--- |
| **Untrusted client tool schema injection** | Frontend sends only `activeTools: string[]`; backend resolves canonical Zod 4 definitions from shared `defineSidekickTools` catalog and generates JSON Schemas server-side. |
| **XSS / Arbitrary code execution via A2UI** | `SidekickSurface.vue` only mounts components present in `Object.hasOwn(catalog, name)`, rejects prototype keys, blocks `innerHTML`/`v-html`, and detects node cycles. |
| **Prompt-injected destructive execution** | `confirm` and `explicit` actions cannot be executed by the LLM directly. Backend stores bound parameters server-side under a signed/opaque, time-limited `actionId` and emits `action_required`. |
| **LLM re-prompting drift on confirmation** | Clicking Confirm calls `POST /action` deterministically with `{ actionId, confirmed: true, confirmationInput? }`. The backend verifies session ownership, expiry, and tier constraints, executes the action directly, and returns structured results + `invalidate` keys. |
| **Voice API key / JWT exposure** | Ephemeral short-lived JWTs minted server-side per session, transmitted only via `['token', jwt]` WebSocket subprotocol, never stored or logged. |
| **Stale view tool race conditions** | Identity-checked `Symbol` ownership tokens on `onScopeDispose` prevent unmounting views from removing newly mounted handlers. |

---

## 3. Alternatives Considered

### 3.1 Sending Full Tool JSON Schemas from Browser to Backend
- **Alternative**: Have `useSidekickTool` send full `{ name, description, jsonSchema }` payloads on every request so the backend needs zero shared code.
- **Why Rejected**: Allows any browser client to tamper with tool descriptions or schemas (a direct prompt-injection vector) and weakens server-side authorization. Sharing a tiny `defineSidekickTools` module via `@twoboots/sidekick-core` gives full end-to-end TypeScript inference and eliminates client-schema trust.

### 3.2 Re-Prompting the LLM After User Confirmation
- **Alternative**: Send a synthetic `"User confirmed action X"` chat message back to the LLM to execute the mutation.
- **Why Rejected**: Non-deterministic, adds latency and token cost, and risks parameter drift between what the user approved and what the LLM subsequently invokes. Deterministic `POST /action` execution guarantees exact-once execution of the approved payload.

### 3.3 Bundling a Pre-Styled UI Component Kit
- **Alternative**: Ship styled chat drawers, buttons, and cards inside `@twoboots/sidekick-vue`.
- **Why Rejected**: Host apps already have design systems (Tailwind, PrimeVue, Vuetify, Radix/Reka, custom CSS). A headless-first composable + strict catalog renderer integrates cleanly with zero CSS conflicts.

### 3.4 Proxying Voice Audio Through the Host Backend
- **Alternative**: Stream browser microphone audio to the host backend and proxy it to Deepgram.
- **Why Rejected**: Doubles audio latency, complicates WebSocket scaling on serverless backends, and degrades barge-in responsiveness. Short-lived ephemeral JWTs enable direct browser-to-Deepgram WebSockets while keeping API keys strictly server-side.

---

## 4. Security, Performance & Scalability

- **Bundle Size & Tree-Shaking**: ESM-only packages with `"sideEffects": false` (except CSS if ever added in playground). `@twoboots/sidekick-voice` is a separate package so text-only apps ship zero Web Audio / Deepgram code.
- **SSR Compatibility**: All browser globals (`window`, `document`, `navigator`, `WebSocket`, `AudioContext`) are guarded so Nuxt and SSR Vue apps never crash during server render.
- **Streaming Backpressure**: SSE parser processes `ReadableStream<Uint8Array>` incrementally using `TextDecoder({ stream: true })` with line buffering so partial UTF-8 chunks and multi-line `data:` frames are handled cleanly without buffering entire responses.
- **Memory Safety**: Every composable (`useSidekickTool`, `useSidekickContext`, `useSidekickHotkey`, `useSidekickVoice`, `useSidekickClient`) cleans up listeners, timers, `AbortController`s, `MediaStream` tracks, and WebSockets on `onScopeDispose`.

---

## 5. Rollout & Migration Strategy

This is a greenfield framework repository. Delivery is phased into five sequential Cooper tracks (detailed in [tracks-breakdown.md](./tracks-breakdown.md)):

1. **Monorepo Foundation** — Establish shared TypeScript, Vitest, Oxlint, Oxfmt, and CI quality gates (`>80%` coverage).
2. **`@twoboots/sidekick-core`** — Freeze and test all Zod 4 contracts, SSE schemas, A2UI schemas, and approval tier types first so downstream packages build on a verified contract.
3. **`@twoboots/sidekick-vue`** — Build the reactive registry, composables, WebMCP mirror, and `SidekickSurface.vue` renderer against `@twoboots/sidekick-core`.
4. **`@twoboots/sidekick-voice`** — Build the optional Deepgram Flux STT/TTS composable with full mocked WebSocket & Web Audio state-machine tests.
5. **`apps/playground`** — Assemble the end-to-end interactive demo app (task board + workspace navigation + mock SSE agent + optional voice toggle) to validate ergonomics and serve as living documentation.

---

## 6. Resolved Architectural Decisions

1. **Client Tool Round-Trip Transport**: When `client_tool` specifies `expectResult: true`, `@twoboots/sidekick-vue` defaults to `POST /tool-result` (configurable endpoint) and supports a custom `onToolResult` transport hook for WebSockets, mock agents, or custom protocols.
2. **A2UI Protocol Alignment**: Strictly aligned with **A2UI v1.0** — `version: "1.0"`, `{ "@path": "/json/pointer" }` (RFC 6901) data bindings, flat component props, `updateComponents`, `updateDataModel` with upsert and `value: null` delete semantics, and `deleteSurface`.
3. **WebMCP Adapter Packaging**: `@vueuse/core` is an **optional peer dependency** of `@twoboots/sidekick-vue`, accessed via a progressive-enhancement adapter that mirrors to VueUse's `useWebMCP` when installed and supported, and gracefully no-ops otherwise.
4. **Package Build Strategy**: Pure `tsc` for `@twoboots/sidekick-core` and `@twoboots/sidekick-voice` (matching `carve` with zero bundler overhead), and Vite library mode + `vue-tsc` / `vite-plugin-dts` for `@twoboots/sidekick-vue` to compile `SidekickSurface.vue`.
