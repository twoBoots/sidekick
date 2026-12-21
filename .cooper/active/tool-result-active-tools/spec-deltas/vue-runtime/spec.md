# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: Post-Render Active Tools Snapshot on Tool Results
The system SHALL populate `activeTools` from the tool registry on every `SidekickToolResultRequest` dispatched by `useSidekickClient`, snapshotting `sidekick.activeToolNames.value` after the tool handler resolves and after Vue `nextTick()` so tools mounted or unmounted by the handler's render are reflected immediately.

#### Scenario: Handler mounts a component registering a new tool
GIVEN a `client_tool` event with `expectResult: true` invokes a handler that mounts a component registering tool B
WHEN `useSidekickClient` dispatches the tool result after `nextTick()`
THEN the payload's `activeTools` array includes B.

#### Scenario: Handler unmounts a component owning an existing tool
GIVEN a `client_tool` event with `expectResult: true` invokes a handler that unmounts a component owning tool C
WHEN `useSidekickClient` dispatches the tool result after `nextTick()`
THEN the payload's `activeTools` array excludes C.
