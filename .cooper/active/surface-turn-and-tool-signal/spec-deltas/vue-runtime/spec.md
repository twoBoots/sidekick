# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: A2UI Surface Turn Provenance
The system SHALL record the creating `turnId` on `A2UISurfaceState` when `useSidekickClient` applies `a2ui` events (including events arriving on `/tool-result` continuation streams) and SHALL preserve the original `turnId` when later turns update components or data models on that same surface.

#### Scenario: Creating and updating a surface across turns
GIVEN a turn `turn-1` emits an `a2ui` `updateComponents` event creating surface `card-1`
WHEN a later turn `turn-2` emits `updateDataModel` or `updateComponents` for `card-1`
THEN `surfaces.value.get('card-1')?.turnId` remains `'turn-1'`
AND a surface created during a `/tool-result` continuation stream records that turn's `turnId`.

### + Requirement: Turn AbortSignal for Client Tool Handlers
The system SHALL pass `{ signal: AbortSignal }` as the second argument to `SidekickToolHandler` via `invokeTool(name, rawArgs, { signal })` and `mirrorToolToWebMCP`, aborting the signal when the invoking turn is cancelled or its stream fails while preserving backwards compatibility with one-argument handlers.

#### Scenario: Cancelling a turn aborts an awaiting client tool handler
GIVEN an async client tool handler that observes `context.signal`
WHEN `client.cancel()` is called while the handler is awaiting
THEN `context.signal.aborted` becomes `true`
AND no `POST /tool-result` request is sent for the cancelled turn.

#### Scenario: Handler completing before cancel sees an unaborted signal
GIVEN a client tool handler that completes normally before any cancellation
WHEN `invokeTool` or `useSidekickClient` invokes the handler
THEN `context.signal.aborted` is `false` during execution.
