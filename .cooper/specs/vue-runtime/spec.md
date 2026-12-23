# Capability Spec: Vue Runtime (`@twoboots/sidekick-vue`)

## Requirements

### Requirement: Component-Lifecycle Tool Registration & Race Safety
The system SHALL register client tools via `useSidekickTool` with a unique ownership token, validate incoming `client_tool` arguments at runtime using Zod 4 before invoking the handler, and perform identity-checked cleanup on `onScopeDispose`.

#### Scenario: Safe remount during route transition
GIVEN a Vue component calls `useSidekickTool(toolDef, handler)`
WHEN a newer component instance registers the same tool name before the previous instance unmounts
THEN `onScopeDispose` of the unmounting instance checks its ownership token
AND does not remove the newly mounted instance's tool registration.

#### Scenario: Runtime argument validation before handler invocation
GIVEN a tool registered via `useSidekickTool` with a Zod 4 input schema
WHEN `registry.invoke(toolName, rawArgs)` is called with invalid arguments
THEN the handler is NOT invoked
AND `invoke` returns `{ ok: false, error }` containing the Zod validation error.

### Requirement: Progressive WebMCP Mirroring
The system SHALL mirror active `useSidekickTool` registrations to `document.modelContext` (via an optional `@vueuse/core` `useWebMCP` adapter or native `document.modelContext`) using `z.toJSONSchema()` when supported, and degrade to a safe no-op when absent or during SSR.

#### Scenario: Mirroring tool lifecycle to document.modelContext
GIVEN a tool registered via `useSidekickTool` with WebMCP mirroring enabled
WHEN the runtime environment exposes `document.modelContext` or a configured `useWebMCP` adapter
THEN the tool name, description, and JSON Schema are mirrored on registration
AND unregistered automatically on scope disposal.

### Requirement: Reactive Context Slices & SSR-Safe Hotkeys
The system SHALL provide `useSidekickContext` for lazy, identity-checked context slice registration and `useSidekickHotkey` for SSR-safe toggle and hold-to-talk keyboard shortcuts that ignore editable inputs by default.

#### Scenario: Hold-to-talk hotkey ignores repeat events and editable inputs
GIVEN a component registers a hold-to-talk shortcut via `useSidekickHotkey`
WHEN the key is held down producing repeated `keydown` events or pressed inside an `<input>` element
THEN `onPress` fires once on initial non-input `keydown` and `onRelease` fires on `keyup`.

### Requirement: Strict Catalog-Only A2UI v1.0 Rendering
The system SHALL render A2UI v1.0 surfaces in `SidekickSurface.vue` strictly through a host-supplied `catalog` map verified with `Object.hasOwn`, with reactive `{ "@path" }` resolution, prop sanitization, cycle protection, and zero raw HTML or script execution.

#### Scenario: Rejecting unknown, cyclic, or unsafe A2UI nodes
GIVEN an A2UI v1.0 surface state and host-supplied `catalog` passed to `SidekickSurface.vue`
WHEN a node references an unknown or prototype component name, a cyclic child ID, or forbidden HTML injection props (`innerHTML`, `outerHTML`)
THEN unknown/prototype component types render only the optional host `#fallback` slot
AND cyclic child references break without infinite recursion
AND forbidden HTML injection props are stripped.

### Requirement: Unified Streaming Client & Deterministic Actions
The system SHALL provide `useSidekickClient` to execute both `command` and `conversation` turns over one SSE protocol, advertising only `activeTools: string[]` and `useSidekickContext` snapshots, dispatching `client_tool` calls (returning `expectResult` payloads via configurable `POST /tool-result` or a custom `onToolResult` hook) and `invalidate` events, and executing `action_required` approvals deterministically via `POST /action`.

#### Scenario: Confirming a pending action deterministically
GIVEN a pending `action_required` card in `useSidekickClient`
WHEN the user confirms the action via `executeAction(actionId, payload)`
THEN the client submits `POST /action` directly without re-prompting the LLM
AND updates the pending action status to `completed`
AND triggers `onInvalidate` for any returned cache keys.

### Requirement: Post-Render Active Tools Snapshot on Tool Results
The system SHALL populate `activeTools` from the tool registry on every `SidekickToolResultRequest` dispatched by `useSidekickClient`, snapshotting `sidekick.activeToolNames.value` after the tool handler resolves and after Vue `nextTick()` so tools mounted or unmounted by the handler's render are reflected immediately.

#### Scenario: Handler mounts a component registering a new tool
GIVEN a `client_tool` event with `expectResult: true` invokes a handler that mounts a component registering tool B
WHEN `useSidekickClient` dispatches the tool result after `nextTick()`
THEN the payload's `activeTools` array includes B.

#### Scenario: Handler unmounts a component owning an existing tool
GIVEN a `client_tool` event with `expectResult: true` invokes a handler that unmounts a component owning tool C
WHEN `useSidekickClient` dispatches the tool result after `nextTick()`
THEN the payload's `activeTools` array excludes C.

### Requirement: Tool-Result Continuation SSE Streams
The system SHALL consume any `text/event-stream` response returned by `POST /tool-result` in `useSidekickClient` through the same SSE parser and event handler as `POST /stream` for the active turn, supporting chained `client_tool` continuations and unified cancellation via `cancel()`, while preserving existing behaviour for non-SSE responses (such as `204` or `application/json`).

#### Scenario: Continuing a turn on the tool-result response stream
GIVEN a turn whose `POST /stream` emits `client_tool` with `expectResult: true` and then closes
WHEN `POST /tool-result` responds with `Content-Type: text/event-stream` containing `spoken` and `turn_end` events
THEN `useSidekickClient` appends the continuation's `spoken` text and applies `turn_end` on the same turn.

#### Scenario: Chaining two client tools across sequential tool-result continuations
GIVEN a turn where `POST /stream` emits client tool A (`expectResult: true`), the first `POST /tool-result` responds with `text/event-stream` emitting client tool B (`expectResult: true`), and the second `POST /tool-result` responds with `text/event-stream` emitting `spoken` and `turn_end`
WHEN `useSidekickClient` executes the turn
THEN tool A and tool B execute in order and the final `spoken` text and `turn_end` complete the same turn.

#### Scenario: Cancelling during a tool-result continuation stream
GIVEN a turn whose `POST /tool-result` continuation request or stream is in flight
WHEN `client.cancel()` is called
THEN the continuation request's `AbortSignal` is aborted
AND the turn finishes with `finishReason: 'cancelled'` and `status` returns to `'idle'`.

### Requirement: A2UI Surface Turn Provenance
The system SHALL record the creating `turnId` on `A2UISurfaceState` when `useSidekickClient` applies `a2ui` events (including events arriving on `/tool-result` continuation streams) and SHALL preserve the original `turnId` when later turns update components or data models on that same surface.

#### Scenario: Creating and updating a surface across turns
GIVEN a turn `turn-1` emits an `a2ui` `updateComponents` event creating surface `card-1`
WHEN a later turn `turn-2` emits `updateDataModel` or `updateComponents` for `card-1`
THEN `surfaces.value.get('card-1')?.turnId` remains `'turn-1'`
AND a surface created during a `/tool-result` continuation stream records that turn's `turnId`.

### Requirement: Turn AbortSignal for Client Tool Handlers
The system SHALL pass `{ signal: AbortSignal }` as the second argument to `SidekickToolHandler` via `invokeTool(name, rawArgs, { signal })` and `mirrorToolToWebMCP`, aborting the signal when the invoking turn is cancelled or its stream fails while preserving backwards compatibility with one-argument handlers.

#### Scenario: Cancelling a turn aborts an awaiting client tool handler
GIVEN an async client tool handler that observes `context.signal`
WHEN `client.cancel()` is called while the handler is awaiting
THEN `context.signal.aborted` becomes `true`
AND no `POST /tool-result` request is sent for the cancelled turn.

#### Scenario: Handler completing before cancel sees an unaborted signal
GIVEN a client tool handler that completes normally before any cancellation
WHEN `invokeTool` or `useSidekickClient` invokes the handler
THEN `context.signal.aborted` is `false` during execution.

### Requirement: Spoken Text Block Separation
The system SHALL track distinct spoken text blocks in `SidekickTurn.blocks` (`readonly string[]`) on `useSidekickClient`, starting a new block whenever a `spoken` event arrives after a `spoken` event with `final: true` in the same turn (including across `/tool-result` continuation streams), and SHALL keep `SidekickTurn.text` equal to `blocks.join('\n\n')`.

#### Scenario: Speaking before and after a client tool in the same turn
GIVEN a turn streams `spoken("Opening board.", final: true)`, a `client_tool`, and then `spoken("2 tasks visible.", final: true)`
WHEN `useSidekickClient` processes the turn (either on one held-open `/stream` or across a `/tool-result` continuation)
THEN `turn.blocks` equals `['Opening board.', '2 tasks visible.']`
AND `turn.text` equals `'Opening board.\n\n2 tasks visible.'`.

#### Scenario: Single block or deltas without final remain unchanged
GIVEN a turn streams multiple `spoken` deltas with `final: false` (never setting `final: true` or setting it only on the last delta)
WHEN `useSidekickClient` processes the turn
THEN all deltas concatenate into a single entry in `turn.blocks` and `turn.text` has no added line breaks.

### Requirement: Continuation Turn Ending Precedence & Truncation Detection
The system SHALL ignore a trailing `turn_end` (`finishReason: 'action_pending'`) from an earlier stream after a `POST /tool-result` `text/event-stream` continuation has run for the same turn so the last continuation's ending (`stop`, `cancelled`, `action_pending`, or `error`) and client `status` are preserved, and SHALL mark a continuation that closes without `turn_end` or `error` (and without cancellation) as `status: 'error'` with a structured `Error` on the turn.

#### Scenario: Continuation ending wins over earlier stream's action_pending
GIVEN a turn whose first stream emits `client_tool` (`expectResult: true`) followed by `turn_end` (`finishReason: 'action_pending'`)
WHEN the `POST /tool-result` continuation ends with `turn_end` (`finishReason: 'stop'`) or an `error` event
THEN the turn's `finishReason` and `status` reflect the continuation's ending (`'stop'` / `'idle'` or `error` / `'error'`), not `'action_pending'`.

#### Scenario: Continuation closing without turn_end or error is marked cut short
GIVEN a turn whose `POST /tool-result` continuation stream emits `spoken` text and then closes without `turn_end` or `error`
WHEN `useSidekickClient` finishes reading the turn
THEN `client.status.value` is `'error'`
AND the turn records an `Error` with `final: true` rather than `'action_pending'`.

#### Scenario: Chained continuations preserve the last continuation's ending
GIVEN a turn with two chained `client_tool` handoffs where both earlier streams end with `turn_end` (`finishReason: 'action_pending'`) and the final continuation ends with `turn_end` (`finishReason: 'stop'`)
WHEN `useSidekickClient` completes the turn
THEN the turn finishes with `finishReason: 'stop'` and `status: 'idle'`.

### Requirement: Typed Client Error Codes
The system SHALL export `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError` from `@twoboots/sidekick-vue` and raise `SidekickClientError` with a stable `code` (and optional HTTP `status`) for every error raised directly by `useSidekickClient` (`'continuation_interrupted'`, `'stream_http_error'`, `'tool_result_http_error'`, `'action_http_error'`, and `'fetch_unavailable'`), preserving existing error messages.

#### Scenario: Distinguishing a cut-short continuation from server errors and network failures
GIVEN a host inspecting `turn.error` or `client.lastError.value`
WHEN a continuation stream closes without `turn_end` or `error`
THEN the error is an instance of `SidekickClientError` with `code === 'continuation_interrupted'` and message `'Continuation stream closed before turn_end.'`
AND HTTP errors on `/stream`, `/tool-result`, and `/action` carry `'stream_http_error'`, `'tool_result_http_error'`, and `'action_http_error'` with their HTTP `status`
AND network rejections remain plain `Error` instances (not `SidekickClientError`) and server `error` events remain `SidekickErrorEvent` objects.
