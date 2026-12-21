# Implementation Plan: `tool-result-stream-continuation`

## Phase 1: TDD Red Tests (`packages/vue/src/useSidekickClient.spec.ts`)
- [x] Add test: a turn whose `/stream` emits `client_tool` (`expectResult: true`) and closes, then continues on `/tool-result` (`text/event-stream`), updates the same turn with `spoken` text and `turn_end`.
- [x] Add test: two chained `client_tool` calls in one turn, each continued on its own `/tool-result` `text/event-stream` response, both run in order and complete the same turn.
- [x] Add test: calling `cancel()` while a `/tool-result` continuation request or stream is active aborts it and ends the turn as `cancelled`.
- [x] Add test: `204 No Content` on `/tool-result` keeps existing held-open `/stream` behaviour unchanged.

## Phase 2: Implementation (`packages/vue/src/useSidekickClient.ts`)
- [x] Extract `consumeSSEStream(body, turnId, turnSessionId, signal)`.
- [x] Pass `signal` to `POST /tool-result`, advertise `Accept: text/event-stream, application/json`, and consume `text/event-stream` responses via `consumeSSEStream`.
- [x] Handle cancellation cleanly whether aborted during `fetch` or mid-stream, and skip `POST /tool-result` if already aborted.

## Phase 3: Docs & Full Verification
- [x] Document both server models (held-open `/stream` vs continuation `/tool-result` stream) in `docs/guide/architecture.md` and `docs/api/vue.md`.
- [x] Run `cooper validate`, `npm run format`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `tool-result-stream-continuation`, and open a PR closing `#15`.
