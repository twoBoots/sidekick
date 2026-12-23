# Design: Keep a Continuation's Ending After a Client Tool (`continuation-turn-ending`)

## Per-Stream State (`packages/vue/src/useSidekickClient.ts`)
Introduce a local state object per `consumeSSEStream` invocation:
```ts
interface StreamReadState {
  sawContinuation: boolean;
  sawTerminalEvent: boolean;
}
```
- `dispatchToolResult` returns `Promise<boolean>` indicating whether a `text/event-stream` continuation ran (`true` when `contentType` includes `text/event-stream` and `response.body !== null`, `false` otherwise).
- In `handleEvent`:
  - `case 'client_tool':` when `dispatchToolResult` returns `true`, set `streamState.sawContinuation = true`.
  - `case 'turn_end':` if `event.finishReason === 'action_pending' && streamState.sawContinuation`, ignore the event (break without modifying `turn` or `status`). Otherwise mark `streamState.sawTerminalEvent = true` and apply `finishReason` / `status` as before.
  - `case 'error':` mark `streamState.sawTerminalEvent = true` and apply error / `status = 'error'` as before.
- At the end of `consumeSSEStream(..., isContinuation)`:
  - If `isContinuation && !signal.aborted && !streamState.sawTerminalEvent && !streamState.sawContinuation`:
    create `const err = new Error('Continuation stream closed before turn_end.');`, set `lastError.value = err`, `status.value = 'error'`, and update the turn with `{ error: err, final: true }`.
