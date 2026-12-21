# Capability Spec: Interactive Playground (`apps/playground`)

## Requirements

### Requirement: End-to-End Framework Demonstration
The system SHALL provide a domain-agnostic Vue 3 + Vite interactive playground (task board and workspace navigation) with a deterministic mock SSE agent demonstrating Short Commands, Long-Lived Conversations, app-shell and view-scoped `useSidekickTool` controls, `SidekickSurface.vue` A2UI v1.0 catalog rendering, deterministic 3-tier approval cards (`confirm` and `explicit`), cache invalidation feedback, and an optional simulated voice mode panel.

#### Scenario: Running Short Commands and Long-Lived Conversations against the mock SSE agent
GIVEN a user interacts with `apps/playground`
WHEN they submit a Short Command or Long-Lived Conversation prompt to filter tasks, navigate views, or request an `archiveCompletedTasks` / `resetWorkspace` action
THEN the mock SSE agent intersects `activeTools` against the shared `defineSidekickTools` catalog
AND executes live `useSidekickTool` handlers, renders A2UI v1.0 cards through `SidekickSurface.vue`, and executes `confirm` / `explicit` approvals deterministically via `POST /action`.

#### Scenario: Switching views updates active tool registrations
GIVEN the user is on the Task Board view where `filterTasks` and `createTask` are registered
WHEN the user switches to the Analytics view
THEN view-scoped tools (`filterTasks`, `createTask`) unregister automatically while the app-shell tool (`navigateToView`) remains active.

### Requirement: Mid-Turn Tool Mount Demonstration
The system SHALL demonstrate a mid-turn tool mount in `apps/playground` where a client tool (`navigateToView`) reveals a view-scoped tool (`highlightMetric`) and the mock SSE agent receives the updated `activeTools` via `POST /tool-result` and invokes the newly mounted tool within the same turn.

#### Scenario: Navigating and invoking a newly mounted tool in a single turn
GIVEN the playground is on the Task Board view where `highlightMetric` is not yet mounted
WHEN the user submits `"inspect done"`
THEN the mock SSE agent invokes `navigateToView` with `expectResult: true`
AND receives `highlightMetric` in the `POST /tool-result` `activeTools` list
AND invokes `highlightMetric` with `{ metric: 'done' }` in the same turn.
