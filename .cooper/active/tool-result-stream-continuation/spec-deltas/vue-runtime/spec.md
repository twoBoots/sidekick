# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: Tool-Result Continuation SSE Streams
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
