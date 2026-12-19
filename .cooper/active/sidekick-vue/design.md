# Technical Design: Vue 3.5+ Headless Runtime (`sidekick-vue`)

Grounded in [rfc-sidekick-architecture/rfc.md](../rfc-sidekick-architecture/rfc.md) (`@twoboots/sidekick-vue` Composable APIs, Resolved Architectural Decisions) and [.cooper/specs/core-protocol/spec.md](../../specs/core-protocol/spec.md).

## Module Layout (`packages/vue/src/`)

| File | Responsibility |
| :--- | :--- |
| `registry.ts` | `createSidekick`, `provideSidekick`, `useSidekick`, `useSidekickToolRegistry`, `SidekickInstance`, `RegisteredSidekickTool`, `SidekickToolInvokeResult` (identity-checked `Symbol` ownership tokens, Zod 4 `safeParse` invocation, lazy context snapshot) |
| `webmcp.ts` | Progressive-enhancement WebMCP mirror adapter (`mirrorToolToWebMCP`) supporting optional `@vueuse/core` `useWebMCP` / `document.modelContext` with `z.toJSONSchema()` and zero-error no-op during SSR or unsupported browsers |
| `useSidekickTool.ts` | `useSidekickTool(toolDef, handler, options?)` — auto-registration, identity-checked `onScopeDispose` cleanup, typed `SidekickToolInput<T>` inference, optional WebMCP mirroring |
| `useSidekickContext.ts` | `useSidekickContext(key, getter)` — reactive context slice registration with identity-checked `onScopeDispose` cleanup |
| `useSidekickHotkey.ts` | `useSidekickHotkey(combo, handler, options?)` — SSR-safe toggle (`Mod+K`, etc.) and hold-to-talk (`onPress` / `onRelease`) shortcut binding |
| `surface.ts` | Pure A2UI v1.0 surface state reducers (`A2UISurfaceState`, `applyA2UIMessageToSurfaces`, `resolveNodeProps`, `sanitizeProps`) using `@twoboots/sidekick-core` (`isDataBinding`, `resolveJsonPointer`, `applyDataModelUpdate`) |
| `SidekickSurface.vue` | Strict catalog-only declarative A2UI v1.0 renderer (`Object.hasOwn(catalog, node.component)`, cycle protection via visited `Set<string>`, `#fallback` slot, zero `v-html`) |
| `useSidekickClient.ts` | Unified SSE client (`sendCommand`, `sendMessage`, `cancel`, `executeAction`, `clearConversation`, reactive `status`, `turns`, `surfaces`, `pendingActions`, `lastError`) |
| `index.ts` | Public barrel re-exporting all composables, `SidekickSurface`, types, and `SIDEKICK_VUE_VERSION` |

Every source module and `SidekickSurface.vue` has a colocated `.spec.ts` unit test file using Vitest + `@testing-library/vue` + `happy-dom`.

## Key Design Invariants

### 1. Race-Safe Tool & Context Lifecycle
- Every `register()` call allocates `const token = Symbol(name)`.
- `unregister()` removes the entry **only** if `currentMap.get(name)?.token === token`.
- Both `useSidekickTool` and `useSidekickContext` bind cleanup via `onScopeDispose` (if `getCurrentScope()` is active).

### 2. Progressive WebMCP Mirroring
- `@vueuse/core` is an optional peer dependency (`peerDependenciesMeta["@vueuse/core"].optional = true`).
- `mirrorToolToWebMCP` never hard-imports `@vueuse/core` at top level in a way that breaks consumers who do not install it; it supports an injectable/configured `webMCPAdapter` (e.g., passing VueUse's `useWebMCP`) and also detects native `document.modelContext` (`registerTool` / `unregisterTool`) when available, degrading to a no-op during SSR or in browsers without `document.modelContext`.

### 3. Strict Catalog-Only `SidekickSurface.vue`
- Resolves components strictly via `Object.hasOwn(props.catalog, node.component)`.
- Strips `innerHTML`, `outerHTML`, `textContent`, `v-html`, and string-valued `on*` event attributes before passing props to host components.
- Resolves nested `{ "@path": "/..." }` bindings reactively against `surface.dataModel`.
- Tracks `visitedIds: ReadonlySet<string>` per recursive branch so cyclic `children` references terminate safely.

### 4. Deterministic Streaming & Actions (`useSidekickClient`)
- Advertises only `activeTools: string[]` (never raw schemas) and lazy `context` snapshots.
- When `client_tool` has `expectResult: true`, invokes `options.onToolResult` if provided; otherwise `POST`s `SidekickToolResultRequest` to `options.toolResultEndpoint ?? '/tool-result'`.
- `executeAction(actionId, decision)` submits `SidekickActionRequest` directly to `options.actionEndpoint ?? '/action'`, parses with `SidekickActionResponseSchema`, updates `pendingActions`, and triggers `options.onInvalidate(res.invalidate)` when present.
