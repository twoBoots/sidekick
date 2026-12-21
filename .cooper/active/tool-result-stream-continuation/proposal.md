# Proposal: Continue a Turn on the Tool-Result Response Stream

## Problem
Currently `useSidekickClient` posts client tool results to `POST /tool-result`, checks `response.ok`, and discards the response body. That requires the host server to hold the original `POST /stream` connection open while the browser executes the client tool. Stateless or load-balanced hosts cannot hold `/stream` open across tool handoffs; instead, they end `/stream` after emitting `client_tool` and return a new `text/event-stream` response from `POST /tool-result` carrying the rest of the turn.

## Proposed Change
1. **`@twoboots/sidekick-vue` (`useSidekickClient`)**:
   - When `POST /tool-result` responds with `Content-Type: text/event-stream` (and a non-null body), consume that response through the same `parseSSEStream` + `handleEvent` pipeline as `POST /stream` for the same turn.
   - Support chaining: a `client_tool` event emitted inside a continuation stream posts its own `POST /tool-result` and consumes its continuation stream in order.
   - Pass the turn's `AbortSignal` to `POST /tool-result` so `cancel()` (or scope disposal) aborts whichever request or stream is currently active and finishes the turn with `finishReason: 'cancelled'`.
   - Keep non-SSE responses (`204`, `application/json`, empty body) working identically so held-open `/stream` servers (such as `apps/playground`) remain unchanged.
2. **Docs (`docs/`)**:
   - Document both server models (held-open `/stream` and continuation `/tool-result` stream) in `docs/guide/architecture.md` and `docs/api/vue.md`.
