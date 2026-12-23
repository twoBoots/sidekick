# Design: Client Error Codes (`client-error-codes`)

## `SidekickClientError` (`packages/vue/src/useSidekickClient.ts`)
```ts
export type SidekickClientErrorCode =
  | 'fetch_unavailable'
  | 'stream_http_error'
  | 'tool_result_http_error'
  | 'action_http_error'
  | 'continuation_interrupted';

export class SidekickClientError extends Error {
  readonly code: SidekickClientErrorCode;
  readonly status?: number;

  constructor(
    code: SidekickClientErrorCode,
    message: string,
    options?: { readonly status?: number; readonly cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'SidekickClientError';
    this.code = code;
    if (options?.status !== undefined) {
      this.status = options.status;
    }
  }
}

export function isSidekickClientError(value: unknown): value is SidekickClientError {
  return value instanceof SidekickClientError;
}
```

## Replacement Sites
1. `resolveFetch()`: `new SidekickClientError('fetch_unavailable', 'Fetch API is unavailable in this environment.')`
2. `consumeSSEStream()` cut-short continuation: `new SidekickClientError('continuation_interrupted', 'Continuation stream closed before turn_end.')`
3. `dispatchToolResult()` non-OK response: `new SidekickClientError('tool_result_http_error', \`Tool result request failed with status ${response.status}.\`, { status: response.status })`
4. `runTurn()` non-OK `/stream` response: `new SidekickClientError('stream_http_error', \`Stream request failed with status ${response.status}.\`, { status: response.status })`
5. `executeAction()` non-OK `/action` response: `new SidekickClientError('action_http_error', \`Action request failed with status ${response.status}.\`, { status: response.status })`

All existing messages remain identical; `SidekickClientError` extends `Error`, keeping full backwards compatibility while letting hosts narrow cleanly without reading `error.message`.
