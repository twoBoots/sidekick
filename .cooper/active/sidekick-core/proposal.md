# Track Proposal: Core Protocol & Contracts (`sidekick-core`)

## Summary

Implement `@twoboots/sidekick-core`, the zero-framework, ESM-only TypeScript + Zod 4 contract package shared between host frontends and backends. It defines canonical client tool catalogs (`defineSidekickTools`), interaction modes (`command` and `conversation`), 3-tier safety approvals (`read`, `confirm`, `explicit`), A2UI v1.0 declarative surface schemas + RFC 6901 JSON Pointer utilities, the unified SSE event protocol, and an incremental SSE chunk parser.

## Scope

### In Scope
- `defineSidekickTools` helper using Zod 4 schemas, tool scope (`app` | `view`), approval tier (`read` | `confirm` | `explicit`), server-side active-name intersection (`selectActive(names)`), `z.toJSONSchema()` export (`toJSONSchemas(names?)`), and typed runtime argument parsing (`validateArgs(name, raw)`).
- Interaction mode (`command` | `conversation`) and request/response envelopes (`SidekickStreamRequestSchema`, `SidekickActionRequestSchema`, `SidekickActionResponseSchema`, `SidekickToolResultRequestSchema`).
- Strict **A2UI v1.0** message schemas (`version: "1.0"`, `updateComponents`, `updateDataModel`, `deleteSurface`, flat component properties, `{ "@path": string }` RFC 6901 data bindings, optional catalog prop schema validation) plus pure RFC 6901 JSON Pointer read/upsert/delete helpers.
- Unified SSE event discriminated union (`turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, `error`) and an incremental `TextDecoder` / `ReadableStream<Uint8Array>` SSE parser (`parseSSEStream` + line-buffered `createSSEParser`).

### Out of Scope
- Vue 3 composables, reactive registry, WebMCP mirroring, or `SidekickSurface.vue` (Track 3: `sidekick-vue`).
- Deepgram Flux browser voice I/O (Track 4: `sidekick-voice`).
- Interactive demo app (Track 5: `sidekick-playground`).
