# Implementation Plan: `client-error-codes`

## Phase 1: TDD Red Tests (`packages/vue/src/useSidekickClient.spec.ts`)
- [x] Verify cut-short continuation sets `SidekickClientError` with `code: 'continuation_interrupted'` and keeps the message `'Continuation stream closed before turn_end.'`.
- [x] Verify HTTP failures on `/stream`, `/tool-result`, and `/action` produce `SidekickClientError` with `'stream_http_error'`, `'tool_result_http_error'`, and `'action_http_error'` plus `status`.
- [x] Verify network rejection (`fetch` throws `TypeError`) is NOT a `SidekickClientError`, and server `error` SSE event is NOT a `SidekickClientError`.

## Phase 2: Implementation
- [x] Add `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError` in `packages/vue/src/useSidekickClient.ts` and export them from `packages/vue/src/index.ts`.
- [x] Replace all 5 client-raised `new Error(...)` sites in `packages/vue/src/useSidekickClient.ts` with `new SidekickClientError(...)`.

## Phase 3: Docs & Full Verification
- [x] Document `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError` in `docs/api/vue.md`.
- [x] Run `cooper validate`, `npm run format`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `client-error-codes`, and open PR closing `#24`.
