# Proposal: Give Client-Raised Errors Stable Error Codes

## Problem
Currently, errors raised directly by `useSidekickClient` — such as a cut-short continuation stream (`Continuation stream closed before turn_end.`) or non-2xx HTTP responses on `/stream`, `/tool-result`, and `/action` — are plain `Error` instances with no structured code. Hosts that want custom UI wording or retry behaviour for a cut-short continuation must match on `error.message`.

## Proposed Change
1. **`@twoboots/sidekick-vue` (`useSidekickClient.ts`, `index.ts`)**:
   - Export `SidekickClientError` (subclass of `Error`), `SidekickClientErrorCode`, and `isSidekickClientError`.
   - Use `SidekickClientError` for all errors raised by `useSidekickClient`, preserving existing error messages:
     - `'continuation_interrupted'` — continuation stream closed without `turn_end` or `error`
     - `'stream_http_error'` (with `status`) — non-OK `/stream` response or missing body
     - `'tool_result_http_error'` (with `status`) — non-OK `/tool-result` response
     - `'action_http_error'` (with `status`) — non-OK `/action` response
     - `'fetch_unavailable'` — `fetch` API unavailable
2. **Docs (`docs/api/vue.md`)**:
   - Document `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError`.
