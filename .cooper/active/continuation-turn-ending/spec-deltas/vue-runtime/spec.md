# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: Continuation Turn Ending Precedence & Truncation Detection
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
