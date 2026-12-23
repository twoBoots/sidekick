# `@twoboots/sidekick-vue` API Reference

Headless Vue 3.5+ composables, reactive tool/context registry, WebMCP mirror adapter, SSE client, and `SidekickSurface.vue`.

## Version

| Export                 | Type           | Value                        |
| :--------------------- | :------------- | :--------------------------- |
| `SIDEKICK_VUE_VERSION` | `const string` | Package version (`'0.5.1'`). |

## Registry & Injection

| Export                                | Signature / Type                                                                      | Description                                                                                                         |
| :------------------------------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------ |
| `createSidekick(options?)`            | `(options?: CreateSidekickOptions) => SidekickInstance`                               | Creates a reactive tool & context registry. Install via `app.use(sidekick)` or pass to `provideSidekick(sidekick)`. |
| `provideSidekick(instanceOrOptions?)` | `(instanceOrOptions?: SidekickInstance \| CreateSidekickOptions) => SidekickInstance` | Provides an existing `SidekickInstance` or creates and provides a new one in the current component tree.            |
| `useSidekick()`                       | `() => SidekickInstance`                                                              | Injects the active `SidekickInstance`. Throws if none is provided.                                                  |
| `useSidekickToolRegistry()`           | `() => SidekickToolRegistry`                                                          | Returns `{ tools, activeToolNames, registerTool, invokeTool, invoke }` from the active `SidekickInstance`.          |
| `SIDEKICK_INJECTION_KEY`              | `InjectionKey<SidekickInstance>`                                                      | Vue injection key used by `provideSidekick`, `createSidekick.install`, and `useSidekick`.                           |

### Registry Types

| Type                                | Shape                                                                                                                                                                           |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CreateSidekickOptions`             | `{ readonly webMCPAdapter?: WebMCPAdapter }`                                                                                                                                    |
| `SidekickInstance`                  | `{ webMCPAdapter?, tools, activeToolNames, install(app), registerTool(def, handler), invokeTool(name, rawArgs, options?), registerContext(key, getter), getContextSnapshot() }` |
| `SidekickToolRegistry`              | `{ tools, activeToolNames, registerTool, invokeTool, invoke }`                                                                                                                  |
| `RegisteredSidekickTool<T>`         | `{ definition: T; handler: SidekickToolHandler<T>; token: symbol }`                                                                                                             |
| `SidekickToolHandler<T>`            | `(args: SidekickToolInput<T>, context: SidekickToolHandlerContext) => unknown \| Promise<unknown>`                                                                              |
| `SidekickToolHandlerContext`        | `{ readonly signal: AbortSignal }`                                                                                                                                              |
| `SidekickToolInvokeOptions`         | `{ readonly signal?: AbortSignal }`                                                                                                                                             |
| `SidekickToolInvokeResult<TResult>` | `{ ok: true; result: TResult } \| { ok: false; error: Error }`                                                                                                                  |
| `SidekickContextGetter`             | `() => unknown`                                                                                                                                                                 |

## Composables

### `useSidekickTool(toolDef, handler, options?)`

Registers a typed client tool for the active Vue effect scope, mirrors to WebMCP by default (`mirrorWebMCP !== false`), and runs token-checked cleanup on `onScopeDispose`. Returns `() => void`.

- `UseSidekickToolOptions`: `{ mirrorWebMCP?: boolean; webMCPAdapter?: WebMCPAdapter; sidekick?: SidekickInstance }`

### `useSidekickContext(key, getter, options?)`

Registers a lazy context getter (`() => unknown`) evaluated on each `POST /stream` request, with token-checked cleanup on `onScopeDispose`. Returns `() => void`.

- `UseSidekickContextOptions`: `{ sidekick?: SidekickInstance }`

### `useSidekickHotkey(combo, handlerOrCallbacks, options?)`

Registers an SSR-safe keyboard shortcut supporting toggle callbacks and hold-to-talk `{ onPress, onRelease }` callbacks (releasing on `keyup` or `window` `blur`). Ignores `event.repeat` and editable inputs by default. Supports `'Mod'` (`Meta` on Apple platforms, `Ctrl` elsewhere). Returns `() => void`.

| Type                               | Shape                                                                                                                                            |
| :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| `SidekickHotkeyHandler`            | `(event: KeyboardEvent) => void`                                                                                                                 |
| `SidekickHotkeyHoldCallbacks`      | `{ onPress?: (event: KeyboardEvent) => void; onRelease?: (event: KeyboardEvent \| FocusEvent) => void }`                                         |
| `SidekickHotkeyHandlerOrCallbacks` | `SidekickHotkeyHandler \| SidekickHotkeyHoldCallbacks`                                                                                           |
| `UseSidekickHotkeyOptions`         | `{ allowInInputs?: boolean; preventDefault?: boolean; enabled?: MaybeRefOrGetter<boolean>; target?: Window \| Document \| HTMLElement \| null }` |

### `useSidekickClient(options?)`

Unified SSE client for ephemeral `command` turns and persistent `conversation` threads.

#### `UseSidekickClientOptions`

| Option               | Type                                                            | Default            | Description                                                                                                                                                       |
| :------------------- | :-------------------------------------------------------------- | :----------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `streamEndpoint`     | `string`                                                        | `'/stream'`        | SSE turn endpoint.                                                                                                                                                |
| `actionEndpoint`     | `string`                                                        | `'/action'`        | Deterministic action execution endpoint.                                                                                                                          |
| `toolResultEndpoint` | `string`                                                        | `'/tool-result'`   | Round-trip endpoint when `client_tool.expectResult === true`. Consumes `text/event-stream` responses as a turn continuation; ignores non-SSE bodies (`204`/JSON). |
| `fetch`              | `typeof globalThis.fetch`                                       | `globalThis.fetch` | Custom fetch implementation for SSR/testing.                                                                                                                      |
| `onInvalidate`       | `(keys: string[]) => void`                                      | `undefined`        | Invoked on `invalidate` SSE events and `POST /action` `invalidate` keys.                                                                                          |
| `onToolResult`       | `(payload: SidekickToolResultRequest) => Promise<void> \| void` | `undefined`        | Overrides `POST /tool-result` when provided.                                                                                                                      |
| `headers`            | `Record<string, string> \| (() => Record<string, string>)`      | `undefined`        | Static or dynamic headers merged into every request.                                                                                                              |
| `sidekick`           | `SidekickInstance`                                              | `useSidekick()`    | Explicit `SidekickInstance` override.                                                                                                                             |

#### `SidekickClient` Return Surface

| Member                              | Type                                                                                      | Description                                                                                                         |
| :---------------------------------- | :---------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| `status`                            | `Ref<SidekickClientStatus>`                                                               | `'idle' \| 'streaming' \| 'error'`                                                                                  |
| `sessionId`                         | `Ref<string \| undefined>`                                                                | Active conversation session ID.                                                                                     |
| `turns`                             | `ShallowRef<readonly SidekickTurn[]>`                                                     | Ordered turns for `conversation` mode.                                                                              |
| `lastCommand`                       | `ShallowRef<SidekickTurn \| null>`                                                        | Latest ephemeral `command` turn.                                                                                    |
| `surfaces`                          | `ShallowRef<ReadonlyMap<string, A2UISurfaceState>>`                                       | Active A2UI v1.0 surfaces keyed by `surfaceId`.                                                                     |
| `pendingActions`                    | `ShallowRef<readonly SidekickPendingAction[]>`                                            | Pending and resolved `action_required` approval cards.                                                              |
| `lastError`                         | `ShallowRef<Error \| SidekickErrorEvent \| null>`                                         | Most recent transport, parse, or protocol error.                                                                    |
| `sendCommand(input, overrides?)`    | `(input: string, overrides?: SidekickSendOverrides) => Promise<void>`                     | Starts an ephemeral `'command'` turn.                                                                               |
| `sendMessage(input, overrides?)`    | `(input: string, overrides?: SidekickSendOverrides) => Promise<void>`                     | Starts a `'conversation'` turn, preserving or generating `sessionId`.                                               |
| `cancel()`                          | `() => void`                                                                              | Aborts the active SSE stream (original `/stream` or `/tool-result` continuation).                                   |
| `executeAction(actionId, decision)` | `(actionId: string, decision: SidekickActionDecision) => Promise<SidekickActionResponse>` | Submits confirmation or rejection to `POST /action`.                                                                |
| `clearConversation()`               | `() => void`                                                                              | Aborts active stream and clears `sessionId`, `turns`, `lastCommand`, `surfaces`, `pendingActions`, and `lastError`. |

Additional client types: `SidekickClientStatus`, `SidekickTurn` (`{ turnId, mode, input, text, blocks, final, finishReason?, error? }`, where each `spoken` event after `final: true` starts a new entry in `blocks` and `text` is `blocks.join('\n\n')`), `SidekickPendingAction`, `SidekickPendingActionStatus`, `SidekickActionDecision`, `SidekickSendOverrides`.

#### Client Errors (`SidekickClientError`)

Errors raised directly by `useSidekickClient` are instances of `SidekickClientError` (an `Error` subclass with a stable `code` and optional HTTP `status`), checked with `isSidekickClientError(err)`:

| Code                         | Raised when                                                                |
| :--------------------------- | :------------------------------------------------------------------------- |
| `'continuation_interrupted'` | A `/tool-result` continuation stream closes without `turn_end` or `error`. |
| `'stream_http_error'`        | `POST /stream` returns a non-2xx response or an empty body (`err.status`). |
| `'tool_result_http_error'`   | `POST /tool-result` returns a non-2xx response (`err.status`).             |
| `'action_http_error'`        | `POST /action` returns a non-2xx response (`err.status`).                  |
| `'fetch_unavailable'`        | No `fetch` implementation is available in the current environment.         |

Server SSE `error` events remain plain `SidekickErrorEvent` objects, and network rejections remain native `Error` instances (such as `TypeError`), so hosts can distinguish all three without inspecting `error.message`.

## WebMCP Mirroring

| Export                                              | Description                                                                                                                                                                        |
| :-------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mirrorToolToWebMCP(definition, handler, options?)` | Mirrors a tool to `options.webMCPAdapter` (e.g. VueUse `useWebMCP`) or native `document.modelContext.registerTool`, returning `WebMCPMirrorHandle` (`{ isSupported, dispose() }`). |
| `MirrorToolToWebMCPOptions`                         | `{ webMCPAdapter?: WebMCPAdapter; document?: Document }`                                                                                                                           |
| `NativeModelContext`                                | `{ registerTool?(registration, options?): unknown; unregisterTool?(name: string): unknown }`                                                                                       |
| `WebMCPAdapter`                                     | `(registration: WebMCPToolRegistration) => WebMCPAdapterResult`                                                                                                                    |
| `WebMCPAdapterResult`                               | `(() => void) \| { stop?: () => void; unregister?: () => void } \| void`                                                                                                           |
| `WebMCPMirrorHandle`                                | `{ readonly isSupported: boolean; dispose(): void }`                                                                                                                               |
| `WebMCPToolRegistration`                            | `{ name, description, inputSchema, annotations?: { readOnlyHint?: boolean }, execute }`                                                                                            |

## A2UI Surface Component & Helpers

| Export                                                   | Signature / Props                                                                                                                                            | Description                                                                                                                                                 |
| :------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SidekickSurface`                                        | Props: `{ surface?: A2UISurfaceState; catalog: Record<string, Component>; rootId?: string }`<br>Slots: `#fallback="{ node }"`                                | Renders an A2UI v1.0 surface using `Object.hasOwn(catalog, node.component)` lookup, branch cycle breaking, and prop sanitisation.                           |
| `applyA2UIMessageToSurfaces(surfaces, message, turnId?)` | `(surfaces: ReadonlyMap<string, A2UISurfaceState>, message: A2UIMessage, turnId?: string) => ReadonlyMap<string, A2UISurfaceState>`                          | Immutably applies `updateComponents`, `updateDataModel`, or `deleteSurface` frames, recording the creating `turnId` and preserving it across later updates. |
| `resolveNodeProps(node, dataModel)`                      | `(node: A2UIComponentNode, dataModel: Record<string, unknown>) => Record<string, unknown>`                                                                   | Resolves non-structural props and nested `{ "@path": "/..." }` bindings against `dataModel`.                                                                |
| `sanitizeProps(props)`                                   | `(props: Record<string, unknown>) => Record<string, unknown>`                                                                                                | Strips `innerHTML`, `outerHTML`, `textContent`, `v-html`, prototype keys, and string-valued `on*` attributes.                                               |
| `A2UISurfaceState`                                       | `{ surfaceId: string; turnId?: string; components: ReadonlyMap<string, A2UIComponentNode>; rootIds: readonly string[]; dataModel: Record<string, unknown> }` | Immutable snapshot of a rendered A2UI surface, including the `turnId` that created it.                                                                      |
