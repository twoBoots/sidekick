# Dual Interaction Modes & 3-Tier Approvals

`useSidekickClient` supports two distinct UX workflows over the same SSE transport, paired with a deterministic 3-tier safety model for mutating actions.

## Short Commands vs Long-Lived Conversations

| Mode                                          | Method                                  | Reactive Target                     | Typical UX                                                                                                                                           |
| :-------------------------------------------- | :-------------------------------------- | :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Short Commands (`command`)**                | `client.sendCommand(input, overrides?)` | `client.lastCommand`                | Command palette (`Mod+K`), push-to-talk voice shortcuts, quick workspace actions. Does not pollute chat history or require a persistent `sessionId`. |
| **Long-Lived Conversations (`conversation`)** | `client.sendMessage(input, overrides?)` | `client.turns` & `client.sessionId` | Persistent sidekick drawer or multi-turn panel. Automatically generates or reuses `sessionId` across turns.                                          |

Calling `sendCommand` or `sendMessage` cancels any active in-flight stream (`AbortController`) before starting the new turn, and `clearConversation()` resets `sessionId`, `turns`, `lastCommand`, `surfaces`, `pendingActions`, and `lastError`.

## 3-Tier Safety & Approval Flow

Every Sidekick tool and server action declares one of three `SidekickApprovalTier` values:

1. **`read`**: Safe, non-mutating reads or view filters (e.g. `filterTasks`, `selectTask`). Executes immediately without user interruption.
2. **`confirm`**: Reversible or low-blast-radius mutations (e.g. moving a task to `done`, assigning a reviewer). The server emits an `action_required` SSE event (`tier: 'confirm'`) and ends the turn with `finishReason: 'action_pending'`. The UI displays an approval card with Confirm / Reject buttons.
3. **`explicit`**: High-impact or irreversible mutations (e.g. `archiveProject`, deleting workspace records). The server emits `action_required` (`tier: 'explicit'`) with an explicit `confirmationPhrase` (for example, `"ARCHIVE-ALPHA"`) that the user must type into `confirmationInput` before confirming.

## Deterministic `POST /action` Execution

Unlike chat loops that send "yes, go ahead" back to an LLM and risk hallucinated parameters or dropped confirmations, Sidekick executes confirmed actions deterministically via `client.executeAction(actionId, decision)` (`POST /action`):

```ts
// Confirm tier
await client.executeAction(action.actionId, true);

// Reject any pending action
await client.executeAction(action.actionId, false);

// Explicit tier with typed confirmation phrase
await client.executeAction(action.actionId, {
  confirmed: true,
  confirmationInput: 'ARCHIVE-ALPHA',
});
```

`executeAction` transitions the pending action's status from `'pending'` to `'executing'`, then to the validated `SidekickActionResponse` status (`'completed'`, `'rejected'`, or `'failed'`).

## Cache Invalidation (`onInvalidate`)

Both `invalidate` SSE events (streamed during a turn) and `POST /action` responses containing `invalidate: string[]` invoke your `onInvalidate(keys)` callback so your host app (TanStack Query, Pinia, or custom stores) can immediately refetch stale workspace data:

```ts
const client = useSidekickClient({
  onInvalidate: (keys) => {
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  },
});
```
