# Technical Design: Core Protocol & Contracts (`sidekick-core`)

Grounded in [rfc-sidekick-architecture/rfc.md](../rfc-sidekick-architecture/rfc.md) (`@twoboots/sidekick-core` Protocol & Contract Design, Resolved Architectural Decisions).

## Module Layout (`packages/core/src/`)

| File | Responsibility |
| :--- | :--- |
| `modes.ts` | `SidekickModeSchema` (`command` \| `conversation`), `SidekickApprovalTierSchema` (`read` \| `confirm` \| `explicit`), `SidekickToolScopeSchema` (`app` \| `view`) |
| `tools.ts` | `defineSidekickTools`, `SidekickToolDefinition`, `SidekickToolCatalog` (`get`, `list`, `selectActive`, `toJSONSchemas`, `validateArgs`) |
| `a2ui.ts` | A2UI v1.0 Zod 4 schemas (`A2UIDataBindingSchema`, `A2UIComponentNodeSchema`, `A2UIUpdateComponentsSchema`, `A2UIUpdateDataModelSchema`, `A2UIDeleteSurfaceSchema`, `A2UIMessageSchema`, `A2UICatalogManifest`), plus RFC 6901 JSON Pointer helpers (`isDataBinding`, `resolveJsonPointer`, `applyDataModelUpdate`) |
| `events.ts` | `SidekickEventSchema` discriminated union (`turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, `error`), `SidekickStreamRequestSchema`, `SidekickActionRequestSchema`, `SidekickActionResponseSchema`, `SidekickToolResultRequestSchema` |
| `sse.ts` | Pure incremental SSE frame parser (`createSSEParser`, `parseSSEStream`) handling chunk boundaries, `\r\n`/`\n` normalization, comments (`:`), multi-line `data:` concatenation, `id:`/`event:` fields, and Zod validation into typed `SidekickParseResult` |
| `index.ts` | Public barrel re-exporting all schemas, types, helpers, and `SIDEKICK_CORE_VERSION` |

Every source file has a colocated `.spec.ts` unit test file.

## Key Contracts & Invariants

### 1. Shared Tool Catalog (`defineSidekickTools`)
- Input: record mapping tool names to `{ description: string, scope: 'app' | 'view', tier: 'read' | 'confirm' | 'explicit', input: z.ZodType }`.
- Preserves exact TypeScript inference for each tool's `input` schema (`InferToolInput<T>`).
- `selectActive(activeNames: readonly string[])`: returns only tools whose names exist as own properties of the catalog (uses `Object.hasOwn` to block prototype pollution like `constructor` / `__proto__`), deduplicating while preserving order.
- `toJSONSchemas(activeNames?: readonly string[])`: uses Zod 4's native `z.toJSONSchema(tool.input)` to emit `{ name, description, scope, tier, parameters: Record<string, unknown> }[]` strictly on the server side.
- `validateArgs(name, rawArgs)`: validates `rawArgs` with `tool.input.safeParse(rawArgs)` returning a discriminated `{ ok: true, data } | { ok: false, error }` result (and `{ ok: false, error: 'unknown_tool' }` for unregistered names).

### 2. A2UI v1.0 & RFC 6901 Data Model Helpers
- `A2UIDataBindingSchema`: `z.strictObject({ '@path': z.string().startsWith('/') })` (or exact `'/'`).
- `A2UIComponentNodeSchema`: `z.object({ id: z.string().min(1), component: z.string().min(1), children: z.array(z.string().min(1)).optional() }).catchall(z.unknown())` — supports A2UI v1.0 flat component properties.
- `A2UIMessageSchema`: `version: z.literal('1.0')` with exactly one operation key (`updateComponents`, `updateDataModel`, or `deleteSurface`) validated as a clean union.
- `resolveJsonPointer(root, pointer)`: RFC 6901 unescaping (`~1` -> `/`, `~0` -> `~`), safe traversal blocking `__proto__`, `constructor`, `prototype` segments.
- `applyDataModelUpdate(model, path, value)`:
  - Pure (returns a new object/value without mutating caller's input).
  - Omitting `path` or `path === '/'` replaces the root model (or clears to `{}` if `value === null`).
  - Intermediate missing objects are auto-created (upsert semantics).
  - `value === null` deletes the target key.
  - Rejects dangerous prototype keys (`__proto__`, `constructor`, `prototype`).

### 3. Unified SSE Protocol & Incremental Parser
- `SidekickEventSchema`: `z.discriminatedUnion('type', [...])` covering all 8 event variants.
- `createSSEParser(onEvent)` / `parseSSEStream(stream)`:
  - Uses `TextDecoder('utf-8')` with `{ stream: true }` so multi-byte UTF-8 characters split across chunks decode accurately.
  - Buffers incomplete lines across chunks; dispatches frames on blank-line delimiter (`\n\n` or `\r\n\r\n`).
  - Ignores SSE comment lines (`:...`) and empty keep-alives.
  - Joins multiple `data:` lines within one event with `\n`, parses JSON, and validates with `SidekickEventSchema.safeParse()`.
  - Yields `{ ok: true, event } | { ok: false, rawData, error }` so callers can handle malformed frames deterministically without crashing the stream.

### 4. Runtime Neutrality
- Zero Vue, DOM, or Node built-in imports. Uses only standard Web APIs (`TextDecoder`, `ReadableStream`) and `zod`.
