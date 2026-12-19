# Spec Delta: Vue Runtime (`@twoboots/sidekick-vue`)

## Requirements

### + Requirement: Component-Lifecycle Tool Registration & Race Safety
+ The system SHALL register client tools via `useSidekickTool` with a unique ownership token, validate incoming `client_tool` arguments at runtime using Zod 4 before invoking the handler, and perform identity-checked cleanup on `onScopeDispose`.

#### Scenario: Safe remount during route transition
+ GIVEN a Vue component calls `useSidekickTool(toolDef, handler)`
+ WHEN a newer component instance registers the same tool name before the previous instance unmounts
+ THEN `onScopeDispose` of the unmounting instance checks its ownership token
+ AND does not remove the newly mounted instance's tool registration.

### + Requirement: Progressive WebMCP Mirroring
+ The system SHALL mirror active `useSidekickTool` registrations to VueUse's `useWebMCP` (`document.modelContext`) via an optional `@vueuse/core` peer-dependency adapter using `z.toJSONSchema()` when installed and supported, and degrade to a safe no-op when absent or during SSR.

#### Scenario: Mirroring tool lifecycle to document.modelContext
+ GIVEN a tool registered via `useSidekickTool` with WebMCP mirroring enabled
+ WHEN the runtime environment exposes `document.modelContext`
+ THEN the tool name, description, and JSON Schema are mirrored to `document.modelContext`
+ AND unregistered automatically on scope disposal.

### + Requirement: Strict Catalog-Only A2UI Rendering
+ The system SHALL render A2UI v1.0 surfaces in `SidekickSurface.vue` strictly through a host-supplied `catalog` map verified with `Object.hasOwn`, with reactive `{ "@path" }` resolution, cycle protection, and zero raw HTML or script execution.

#### Scenario: Rejecting unknown or cyclic A2UI nodes
+ GIVEN an A2UI surface state and host-supplied `catalog` passed to `SidekickSurface.vue`
+ WHEN a node references an unknown component name or a cyclic child ID
+ THEN unknown component types render only the optional host `#fallback` slot
+ AND cyclic child references are broken without infinite recursion.

### + Requirement: Unified Streaming Client & Deterministic Actions
+ The system SHALL provide `useSidekickClient` to execute both `command` and `conversation` turns over one SSE protocol, advertising only `activeTools: string[]` and `useSidekickContext` snapshots, dispatching `client_tool` calls (returning `expectResult` payloads via configurable `POST /tool-result` or a custom `onToolResult` hook) and `invalidate` events, and executing `action_required` approvals via `POST /action`.

#### Scenario: Confirming a pending action deterministically
+ GIVEN a pending `action_required` card in `useSidekickClient`
+ WHEN the user confirms the action via `executeAction(actionId, payload)`
+ THEN the client submits `POST /action` directly without re-prompting the LLM
+ AND triggers `onInvalidate` for any returned cache keys.
