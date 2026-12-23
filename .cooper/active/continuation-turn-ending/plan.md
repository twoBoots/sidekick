# Implementation Plan: `continuation-turn-ending`

## Phase 1: TDD Red Tests (`packages/vue/src/useSidekickClient.spec.ts`)
- [x] Test: first stream emits `client_tool` + `turn_end(action_pending)`, continuation ends with `turn_end(stop)` -> turn ends as `stop` (`status: 'idle'`).
- [x] Test: first stream emits `client_tool` + `turn_end(action_pending)`, continuation ends with `error` -> turn ends in error (`status: 'error'`, `turn.error` set, `finishReason` not `'action_pending'`).
- [x] Test: first stream emits `client_tool` + `turn_end(action_pending)`, continuation closes with no `turn_end` or `error` -> turn ends in error (`status: 'error'`, `turn.error` set, `finishReason` not `'action_pending'`).
- [x] Test: two chained `client_tool` handoffs where both earlier streams end with `turn_end(action_pending)` and the final continuation ends with `turn_end(stop)` -> last continuation's `stop` wins.

## Phase 2: Implementation (`packages/vue/src/useSidekickClient.ts`)
- [x] Track `StreamReadState` (`sawContinuation`, `sawTerminalEvent`) in `consumeSSEStream`.
- [x] Return `boolean` from `dispatchToolResult` indicating whether a continuation stream ran.
- [x] Ignore `turn_end(action_pending)` when `sawContinuation` is `true`, and report an error when a continuation closes without `turn_end` or `error`.

## Phase 3: Verification & PR
- [x] Run `cooper validate`, `npm run format`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `continuation-turn-ending`, and open PR closing `#22`.
