# Design: Continue a Turn on the Tool-Result Response Stream

## Stream Consumption Pipeline (`packages/vue/src/useSidekickClient.ts`)
Extract a shared helper inside `useSidekickClient`:
```ts
async function consumeSSEStream(
  body: ReadableStream<Uint8Array>,
  turnId: string,
  turnSessionId: string | undefined,
  signal: AbortSignal,
): Promise<void> {
  for await (const frame of parseSSEStream(body)) {
    if (signal.aborted) {
      break;
    }
    if (!frame.ok) {
      lastError.value = frame.error;
      status.value = 'error';
      continue;
    }
    await handleEvent(frame.event, turnId, turnSessionId, signal);
  }
}
```

## Tool Result Dispatch & Continuation
In `handleEvent` (`case 'client_tool'`):
- Run `sidekick.invokeTool(event.toolName, event.args)`.
- If `event.expectResult === true`:
  - `await nextTick();`
  - If `signal.aborted`, return immediately without posting.
  - Build `SidekickToolResultRequest` (using `sessionId.value ?? turnSessionId` when in conversation mode).
  - Call `await dispatchToolResult(payload, fallbackTurnId, turnSessionId, signal)`.

In `dispatchToolResult`:
- If `options?.onToolResult !== undefined`, invoke `await options.onToolResult(payload); return;`.
- Otherwise, `fetchFn(toolResultEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json', ...resolveHeaders(options?.headers) }, body: JSON.stringify(payload), signal })`.
- Check `response.ok`.
- Inspect `response.headers.get('content-type') ?? ''`. If it includes `'text/event-stream'` (case-insensitive) and `response.body !== null`, call `await consumeSSEStream(response.body, turnId, turnSessionId, signal)`.
- Otherwise return immediately (preserving held-open `/stream` behaviour).

## Cancellation Across Original and Continuation Streams
Because both `POST /stream` and every `POST /tool-result` receive the turn's `controller.signal`:
- Calling `cancel()` (or disposing the Vue effect scope) aborts whichever request or stream is currently active.
- If `consumeSSEStream` exits via `signal.aborted` (without `fetch` throwing `AbortError`), `runTurn` checks `controller.signal.aborted` immediately after `consumeSSEStream` returns and marks the turn `{ finishReason: 'cancelled', final: true }` and resets `status.value = 'idle'`.

## Docs
- `docs/guide/architecture.md`: Add a concise "Tool-Result Server Models" section comparing the held-open `/stream` model (`200`/`204` on `/tool-result`) and the continuation stream model (`text/event-stream` on `/tool-result`).
- `docs/api/vue.md`: Note in `toolResultEndpoint` and `cancel()` descriptions that `text/event-stream` responses from `POST /tool-result` continue the same turn and are aborted by `cancel()`.
