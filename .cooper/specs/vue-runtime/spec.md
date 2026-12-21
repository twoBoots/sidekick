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
