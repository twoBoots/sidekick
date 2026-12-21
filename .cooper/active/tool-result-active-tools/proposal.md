# Proposal: Report Mounted Tools With Client Tool Results

## Problem
A client tool handler can change what is mounted on screen (for example, navigating to another view or opening a detail panel) and therefore change which view-scoped tools are registered. Today, the host backend only receives `activeTools` on the initial `POST /stream` request; `SidekickToolResultRequestSchema` (`POST /tool-result`) only carries `turnId`, `callId`, `sessionId`, `result`, and `error`. As a result, the agent cannot discover or invoke tools mounted mid-turn until the user's next turn.

## Proposed Change
1. **`@twoboots/sidekick-core`**: Add optional `activeTools: z.array(z.string()).optional()` to `SidekickToolResultRequestSchema` so existing hosts remain backwards-compatible.
2. **`@twoboots/sidekick-vue`**: In `useSidekickClient`, after a `client_tool` handler resolves (when `expectResult === true`), await `nextTick()` and attach `activeTools: [...sidekick.activeToolNames.value]` to the `SidekickToolResultRequest` payload.
3. **`apps/playground`**: Demonstrate a mid-turn tool mount: add a view-scoped `highlightMetric` tool inside `AnalyticsView`, and update the mock SSE agent so a command like `"inspect done"` from the Task Board calls `navigateToView({ view: 'analytics' })` with `expectResult: true`, reads `activeTools` from `POST /tool-result`, and invokes `highlightMetric` in the same turn.
4. **`docs`**: Add a concise note in `docs/guide/tools-and-webmcp.md` explaining that handlers which navigate should resolve only after the target view has mounted, and update the `SidekickToolResultRequestSchema` entry in `docs/api/core.md`.

## Non-Goals
- Sending raw tool schemas from the client (the server still resolves definitions strictly via `defineSidekickTools().selectActive(activeTools)`).
- Changing `client_tool` fire-and-forget events where `expectResult` is omitted or `false`.
