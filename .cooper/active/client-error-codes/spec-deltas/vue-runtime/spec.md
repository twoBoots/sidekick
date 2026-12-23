# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: Typed Client Error Codes
The system SHALL export `SidekickClientError`, `SidekickClientErrorCode`, and `isSidekickClientError` from `@twoboots/sidekick-vue` and raise `SidekickClientError` with a stable `code` (and optional HTTP `status`) for every error raised directly by `useSidekickClient` (`'continuation_interrupted'`, `'stream_http_error'`, `'tool_result_http_error'`, `'action_http_error'`, and `'fetch_unavailable'`), preserving existing error messages.

#### Scenario: Distinguishing a cut-short continuation from server errors and network failures
GIVEN a host inspecting `turn.error` or `client.lastError.value`
WHEN a continuation stream closes without `turn_end` or `error`
THEN the error is an instance of `SidekickClientError` with `code === 'continuation_interrupted'` and message `'Continuation stream closed before turn_end.'`
AND HTTP errors on `/stream`, `/tool-result`, and `/action` carry `'stream_http_error'`, `'tool_result_http_error'`, and `'action_http_error'` with their HTTP `status`
AND network rejections remain plain `Error` instances (not `SidekickClientError`) and server `error` events remain `SidekickErrorEvent` objects.
