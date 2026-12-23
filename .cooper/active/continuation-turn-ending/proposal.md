# Proposal: Keep a Continuation's Ending After a Client Tool

## Problem
When a stateless server hands off a client tool, it ends the original `/stream` response with `turn_end` (`finishReason: 'action_pending'`). Because `useSidekickClient` awaits the tool handler, posts `POST /tool-result`, and reads the continuation stream to completion *before* reading the next frame of the original `/stream`, the earlier stream's trailing `turn_end` (`action_pending`) arrives last and overwrites the continuation's actual ending (`stop`, `cancelled`, `error`, or a cut-short stream).

## Proposed Change
In `@twoboots/sidekick-vue` (`useSidekickClient.ts`):
1. Track per-stream state (`sawContinuation`, `sawTerminalEvent`) inside `consumeSSEStream`.
2. Ignore `turn_end` with `finishReason: 'action_pending'` on any stream that has already handed off to a `text/event-stream` continuation, so the last continuation's `finishReason`, `error`, and `status` always win (including across chained multi-tool continuations).
3. If a continuation stream closes without emitting `turn_end` or `error` (and without being cancelled), mark the turn as failed (`status: 'error'`, `lastError` and `turn.error` set to a fixed error message, `turn.final: true`) rather than leaving it as `idle` or `action_pending`.
4. Leave held-open `/stream` servers (where `/tool-result` does not return `text/event-stream`) completely unchanged.
