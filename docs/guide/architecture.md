# Architecture & Security Model

Sidekick is organized as a focused TypeScript monorepo where pure protocol contracts are shared between browser and backend runtimes without pulling Vue or browser globals into server code.

## Monorepo Topology

| Workspace         | Package                         | Purpose                                                                                                               |
| :---------------- | :------------------------------ | :-------------------------------------------------------------------------------------------------------------------- |
| `packages/core`   | `@twoboots/sidekick-core`       | Pure TypeScript + Zod 4 tool contracts, SSE parser, A2UI v1.0 schemas, JSON Pointer helpers, and approval/mode types. |
| `packages/vue`    | `@twoboots/sidekick-vue`        | Headless Vue 3.5+ composables, reactive tool/context registry, WebMCP mirroring, and `SidekickSurface.vue`.           |
| `packages/voice`  | `@twoboots/sidekick-voice`      | Optional Deepgram Flux STT/TTS composable (`useSidekickVoice`) and browser PCM16 capture/playback helpers.            |
| `apps/playground` | `@twoboots/sidekick-playground` | Interactive Vue 3 + Vite Task Board demo with a mock SSE agent and voice simulator.                                   |
| `docs`            | `@twoboots/sidekick-docs`       | VitePress documentation site and CI-verified executable snippets.                                                     |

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

## Shared Tool Schema Security Boundary

Sidekick never trusts the browser to supply raw tool definitions or JSON Schemas at runtime:

1. **Shared Catalog (`defineSidekickTools`)**: Both the host frontend and backend import the same `SidekickToolCatalog`.
2. **Active Tool Name Intersection**: On each `POST /stream` turn, `useSidekickClient` sends only `activeTools: string[]` (the names of tools currently mounted in the Vue tree).
3. **Server-Side Serialization**: The backend intersects `activeTools` against the canonical catalog with `catalog.selectActive(req.activeTools)` and `catalog.toJSONSchemas(req.activeTools)`. Prototype keys (`__proto__`, `constructor`, `prototype`) and unknown names are silently dropped.
4. **Runtime Validation**: Both server and client (`invokeTool`) validate tool arguments against the Zod 4 schema before execution.

## Unified SSE Turn Sequence

Both Short Commands (`mode: 'command'`) and Conversations (`mode: 'conversation'`) share one Server-Sent Events stream validated against `SidekickEventSchema`:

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
    Client->>Server: POST /tool-result { turnId, callId, result | error }
  end
  Server-->>Client: invalidate { turnId, keys }
  opt Tier is confirm or explicit
    Server-->>Client: action_required { actionId, tier, title, summary, confirmationPhrase?, expiresAt }
  end
  Server-->>Client: turn_end { turnId, finishReason }
```
