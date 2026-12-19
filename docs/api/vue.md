# `@twoboots/sidekick-vue` API Reference

Headless Vue 3.5+ composables, reactive tool & context registry, progressive WebMCP mirroring, streaming client, and `SidekickSurface.vue` A2UI renderer.

## Version

| Export                 | Type           | Value / Description          |
| :--------------------- | :------------- | :--------------------------- |
| `SIDEKICK_VUE_VERSION` | `const string` | Package version (`'0.1.0'`). |

## Registry & Injection

| Export                                | Signature / Type                                                                      | Description                                                                                                                                 |
| :------------------------------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------ |
| `createSidekick(options?)`            | `(options?: CreateSidekickOptions) => SidekickInstance`                               | Creates a reactive Sidekick tool & context registry that can be installed via `app.use(sidekick)` or passed to `provideSidekick(sidekick)`. |
| `provideSidekick(instanceOrOptions?)` | `(instanceOrOptions?: SidekickInstance \| CreateSidekickOptions) => SidekickInstance` | Provides an existing `SidekickInstance` or creates and provides a new one in the current Vue component tree.                                |
| `useSidekick()`                       | `() => SidekickInstance`                                                              | Injects the active `SidekickInstance`, throwing a clear error if none was provided.                                                         |
| `useSidekickToolRegistry()`           | `() => SidekickToolRegistry`                                                          | Returns `{ tools, activeToolNames, registerTool, invokeTool, invoke }` from the active `SidekickInstance`.                                  |
| `SIDEKICK_INJECTION_KEY`              | `InjectionKey<SidekickInstance>`                                                      | Vue injection key used by `provideSidekick`, `createSidekick.install`, and `useSidekick`.                                                   |

### Registry Types

| Type                                | Description                                                                                                                                                           |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CreateSidekickOptions`             | `{ readonly webMCPAdapter?: WebMCPAdapter }`                                                                                                                          |
| `SidekickInstance`                  | `{ webMCPAdapter?, tools, activeToolNames, install(app), registerTool(def, handler), invokeTool(name, rawArgs), registerContext(key, getter), getContextSnapshot() }` |
| `SidekickToolRegistry`              | `{ tools, activeToolNames, registerTool, invokeTool, invoke }`                                                                                                        |
| `RegisteredSidekickTool<T>`         | `{ definition: T; handler: SidekickToolHandler<T>; token: symbol }`                                                                                                   |
| `SidekickToolHandler<T>`            | `(args: SidekickToolInput<T>) => unknown \| Promise<unknown>`                                                                                                         |
| `SidekickToolInvokeResult<TResult>` | `{ ok: true; result: TResult } \| { ok: false; error: Error }`                                                                                                        |
| `SidekickContextGetter`             | `() => unknown`                                                                                                                                                       |

## Composables

### `useSidekickTool(toolDef, handler, options?)`

Registers a typed client tool for the active Vue component/effect scope, mirrors it to WebMCP by default (`mirrorWebMCP !== false`), and performs identity-checked cleanup on `onScopeDispose`. Returns a manual `() => void` cleanup function.

- `UseSidekickToolOptions`: `{ mirrorWebMCP?: boolean; webMCPAdapter?: WebMCPAdapter; sidekick?: SidekickInstance }`

### `useSidekickContext(key, getter, options?)`

Registers a lazy context slice getter (`() => unknown`) sampled on each `POST /stream` request, with identity-checked cleanup on `onScopeDispose`. Returns a manual `() => void` cleanup function.

- `UseSidekickContextOptions`: `{ sidekick?: SidekickInstance }`

### `useSidekickHotkey(combo, handlerOrCallbacks, options?)`

Registers an SSR-safe keyboard shortcut supporting both toggle callbacks and hold-to-talk `{ onPress, onRelease }` callbacks (releasing on `keyup` or `window` `blur`), ignoring `event.repeat` and editable elements by default. Supports cross-platform `'Mod'` (`Meta` on Apple platforms, `Ctrl` elsewhere). Returns a manual `() => void` stop function.

| Type                               | Description                                                                                                                                      |
| :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| `SidekickHotkeyHandler`            | `(event: KeyboardEvent) => void`                                                                                                                 |
| `SidekickHotkeyHoldCallbacks`      | `{ onPress?: (event: KeyboardEvent) => void; onRelease?: (event: KeyboardEvent \| FocusEvent) => void }`                                         |
| `SidekickHotkeyHandlerOrCallbacks` | `SidekickHotkeyHandler \| SidekickHotkeyHoldCallbacks`                                                                                           |
| `UseSidekickHotkeyOptions`         | `{ allowInInputs?: boolean; preventDefault?: boolean; enabled?: MaybeRefOrGetter<boolean>; target?: Window \| Document \| HTMLElement \| null }` |

### `useSidekickClient(options?)`

Unified SSE streaming client composable for both ephemeral `command` turns and persistent `conversation` threads.

#### `UseSidekickClientOptions`

| Option               | Type                                                            | Default            | Description                                                               |
| :------------------- | :-------------------------------------------------------------- | :----------------- | :------------------------------------------------------------------------ |
| `streamEndpoint`     | `string`                                                        | `'/stream'`        | SSE turn endpoint.                                                        |
| `actionEndpoint`     | `string`                                                        | `'/action'`        | Deterministic action confirmation endpoint.                               |
| `toolResultEndpoint` | `string`                                                        | `'/tool-result'`   | Round-trip endpoint when `client_tool.expectResult === true`.             |
| `fetch`              | `typeof globalThis.fetch`                                       | `globalThis.fetch` | Custom fetch implementation for SSR/testing.                              |
| `onInvalidate`       | `(keys: string[]) => void`                                      | `undefined`        | Called on `invalidate` SSE events and `POST /action` `invalidate` arrays. |
| `onToolResult`       | `(payload: SidekickToolResultRequest) => Promise<void> \| void` | `undefined`        | Custom handler overriding `POST /tool-result`.                            |
| `headers`            | `Record<string, string> \| (() => Record<string, string>)`      | `undefined`        | Static or dynamic headers merged into every request.                      |
| `sidekick`           | `SidekickInstance`                                              | `useSidekick()`    | Explicit `SidekickInstance` override.                                     |

#### `SidekickClient` Return Surface

| Member                              | Type                                                                                      | Description                                                                                                           |
| :---------------------------------- | :---------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| `status`                            | `Ref<SidekickClientStatus>`                                                               | `'idle' \| 'streaming' \| 'error'`                                                                                    |
| `sessionId`                         | `Ref<string \| undefined>`                                                                | Active conversation session ID.                                                                                       |
| `turns`                             | `ShallowRef<readonly SidekickTurn[]>`                                                     | Ordered turns for `conversation` mode.                                                                                |
| `lastCommand`                       | `ShallowRef<SidekickTurn \| null>`                                                        | Latest ephemeral `command` turn.                                                                                      |
| `surfaces`                          | `ShallowRef<ReadonlyMap<string, A2UISurfaceState>>`                                       | Active A2UI v1.0 surfaces keyed by `surfaceId`.                                                                       |
| `pendingActions`                    | `ShallowRef<readonly SidekickPendingAction[]>`                                            | Pending and resolved `action_required` approval cards.                                                                |
| `lastError`                         | `ShallowRef<Error \| SidekickErrorEvent \| null>`                                         | Most recent transport, parse, or protocol error.                                                                      |
| `sendCommand(input, overrides?)`    | `(input: string, overrides?: SidekickSendOverrides) => Promise<void>`                     | Starts an ephemeral `'command'` turn.                                                                                 |
| `sendMessage(input, overrides?)`    | `(input: string, overrides?: SidekickSendOverrides) => Promise<void>`                     | Starts a `'conversation'` turn, preserving/generating `sessionId`.                                                    |
| `cancel()`                          | `() => void`                                                                              | Aborts the active SSE stream.                                                                                         |
| `executeAction(actionId, decision)` | `(actionId: string, decision: SidekickActionDecision) => Promise<SidekickActionResponse>` | Submits deterministic confirmation/rejection to `POST /action`.                                                       |
| `clearConversation()`               | `() => void`                                                                              | Cancels in-flight work and clears `sessionId`, `turns`, `lastCommand`, `surfaces`, `pendingActions`, and `lastError`. |

Additional client types: `SidekickClientStatus`, `SidekickTurn`, `SidekickPendingAction`, `SidekickPendingActionStatus`, `SidekickActionDecision`, `SidekickSendOverrides`.

## WebMCP Mirroring

| Export                                              | Description                                                                                                                                                                         |
| :-------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mirrorToolToWebMCP(definition, handler, options?)` | Mirrors a tool to `options.webMCPAdapter` (e.g., VueUse `useWebMCP`) or native `document.modelContext.registerTool`, returning `WebMCPMirrorHandle` (`{ isSupported, dispose() }`). |
| `MirrorToolToWebMCPOptions`                         | `{ webMCPAdapter?: WebMCPAdapter; document?: Document }`                                                                                                                            |
| `NativeModelContext`                                | `{ registerTool?(registration, options?): unknown; unregisterTool?(name: string): unknown }`                                                                                        |
| `WebMCPAdapter`                                     | `(registration: WebMCPToolRegistration) => WebMCPAdapterResult`                                                                                                                     |
| `WebMCPAdapterResult`                               | `(() => void) \| { stop?: () => void; unregister?: () => void } \| void`                                                                                                            |
| `WebMCPMirrorHandle`                                | `{ readonly isSupported: boolean; dispose(): void }`                                                                                                                                |
| `WebMCPToolRegistration`                            | `{ name, description, inputSchema, annotations?: { readOnlyHint?: boolean }, execute }`                                                                                             |

## A2UI Surface Component & Helpers

| Export                                          | Signature / Props                                                                                                                           | Description                                                                                                                                            |
| :---------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SidekickSurface`                               | Props: `{ surface?: A2UISurfaceState; catalog: Record<string, Component>; rootId?: string }`<br>Slots: `#fallback="{ node }"`               | Declaratively renders an A2UI v1.0 surface using only `Object.hasOwn(catalog, node.component)` components with cycle protection and prop sanitization. |
| `applyA2UIMessageToSurfaces(surfaces, message)` | `(surfaces: ReadonlyMap<string, A2UISurfaceState>, message: A2UIMessage) => ReadonlyMap<string, A2UISurfaceState>`                          | Immutably applies `updateComponents`, `updateDataModel`, or `deleteSurface` frames.                                                                    |
| `resolveNodeProps(node, dataModel)`             | `(node: A2UIComponentNode, dataModel: Record<string, unknown>) => Record<string, unknown>`                                                  | Resolves non-structural props and nested `{ "@path": "/..." }` bindings against `dataModel`.                                                           |
| `sanitizeProps(props)`                          | `(props: Record<string, unknown>) => Record<string, unknown>`                                                                               | Strips `innerHTML`, `outerHTML`, `textContent`, `v-html`, prototype keys, and string-valued `on*` attributes.                                          |
| `A2UISurfaceState`                              | `{ surfaceId: string; components: ReadonlyMap<string, A2UIComponentNode>; rootIds: readonly string[]; dataModel: Record<string, unknown> }` | Immutable snapshot of a rendered A2UI surface.                                                                                                         |
