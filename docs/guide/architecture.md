# Architecture & Security

Protocol contracts live in `@twoboots/sidekick-core` with zero Vue or browser dependencies. Server and client import the same schemas.

## Monorepo Layout

| Workspace         | Package                         | Responsibility                                                                                               |
| :---------------- | :------------------------------ | :----------------------------------------------------------------------------------------------------------- |
| `packages/core`   | `@twoboots/sidekick-core`       | Zod 4 tool contracts, SSE parser, A2UI v1.0 schemas, RFC 6901 JSON Pointer helpers, and mode/approval types. |
| `packages/vue`    | `@twoboots/sidekick-vue`        | Vue 3.5+ composables, reactive tool/context registry, WebMCP adapter, and `SidekickSurface.vue`.             |
| `packages/voice`  | `@twoboots/sidekick-voice`      | Optional Deepgram Flux STT/TTS composable (`useSidekickVoice`) and browser PCM16 capture/playback adapters.  |
| `apps/playground` | `@twoboots/sidekick-playground` | Vue 3 + Vite Task Board demo with a deterministic mock SSE agent and voice simulator.                        |
| `docs`            | `@twoboots/sidekick-docs`       | VitePress docs site and Vitest-verified code snippets.                                                       |

```mermaid
flowchart LR
  Core["@twoboots/sidekick-core\n(Zod 4 Schemas, SSE Parser, A2UI)"]
  Vue["@twoboots/sidekick-vue\n(Composables, Registry, SidekickSurface)"]
  Voice["@twoboots/sidekick-voice\n(Deepgram Flux FSM, Web Audio)"]
  Playground["apps/playground\n(Interactive Demo)"]
  Server["Host Backend Agent\n(/stream, /action, /tool-result)"]

  Vue --> Core
  Voice --> Core
  Server --> Core
  Playground --> Vue
  Playground --> Voice
  Playground --> Core
```

## Tool Schema Security Boundary

The backend never accepts raw tool definitions or JSON Schemas from the browser:

1. **Shared catalog**: Frontend and backend import the same `defineSidekickTools` catalog.
2. **Name-only advertisement**: On `POST /stream`, `useSidekickClient` sends `activeTools: string[]` (currently mounted tool names only).
3. **Server-side intersection**: The backend calls `catalog.selectActive(req.activeTools)` and `catalog.toJSONSchemas(req.activeTools)`. Unknown names and prototype keys (`__proto__`, `constructor`, `prototype`) are dropped.
4. **Dual validation**: Server and browser (`invokeTool`) both run Zod 4 `safeParse` before executing tool arguments.

## Unified SSE Turn Flow

Short Commands (`mode: 'command'`) and Conversations (`mode: 'conversation'`) run over one SSE stream validated by `SidekickEventSchema`:

```mermaid
sequenceDiagram
  participant User
  participant Client as useSidekickClient (Vue)
  participant Server as Host Agent (/stream)

  User->>Client: sendCommand / sendMessage
  Client->>Server: POST /stream { mode, turnId, input, activeTools, context }
  Server-->>Client: turn_start { turnId, sessionId?, mode }
  Server-->>Client: spoken { turnId, delta, final: false }
  Server-->>Client: a2ui { turnId, message: updateComponents / updateDataModel }
  Server-->>Client: client_tool { turnId, callId, toolName, args, expectResult }
  Client->>Client: sidekick.invokeTool(toolName, args)
  opt expectResult === true
    Client->>Server: POST /tool-result { turnId, callId, result | error, activeTools }
  end
  Server-->>Client: invalidate { turnId, keys }
  opt Tier is confirm or explicit
    Server-->>Client: action_required { actionId, tier, title, summary, confirmationPhrase?, expiresAt }
  end
  Server-->>Client: turn_end { turnId, finishReason }
```

## Tool-Result Server Models

`useSidekickClient` supports two backend architectures for `client_tool` handoffs (`expectResult: true`):

1. **Held-open `/stream` (single connection)**: The server keeps the original `POST /stream` response open while the browser runs the tool, returns `204` or `200 application/json` from `POST /tool-result`, and continues emitting events on `/stream`. This is what `apps/playground` uses.
2. **Continuation `/tool-result` stream (stateless handoffs)**: The server closes `POST /stream` after emitting `client_tool`, persists turn state, and answers `POST /tool-result` with `Content-Type: text/event-stream`. `useSidekickClient` parses that response through the same SSE handler for the active turn, chains further `client_tool` handoffs the same way, and aborts whichever stream is active when `cancel()` is called.

When a turn speaks before and after a `client_tool` (on one stream or across a continuation), the server should send `final: true` on the last `spoken` event of every text block, not only the final block of the turn. `useSidekickClient` starts a new entry in `turn.blocks` after each `final: true` and joins them with `"\n\n"` in `turn.text`.
