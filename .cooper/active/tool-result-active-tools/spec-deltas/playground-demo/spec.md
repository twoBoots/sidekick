# Spec Delta: Interactive Playground (`playground-demo`)

## Requirements

### + Requirement: Mid-Turn Tool Mount Demonstration
The system SHALL demonstrate a mid-turn tool mount in `apps/playground` where a client tool (`navigateToView`) reveals a view-scoped tool (`highlightMetric`) and the mock SSE agent receives the updated `activeTools` via `POST /tool-result` and invokes the newly mounted tool within the same turn.

#### Scenario: Navigating and invoking a newly mounted tool in a single turn
GIVEN the playground is on the Task Board view where `highlightMetric` is not yet mounted
WHEN the user submits `"inspect done"`
THEN the mock SSE agent invokes `navigateToView` with `expectResult: true`
AND receives `highlightMetric` in the `POST /tool-result` `activeTools` list
AND invokes `highlightMetric` with `{ metric: 'done' }` in the same turn.
