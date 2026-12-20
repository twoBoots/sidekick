# Modes & Approvals

`useSidekickClient` runs two interaction modes over one SSE stream and enforces a 3-tier safety model for mutating actions.

## Short Commands vs Long-Lived Conversations

| Mode                                          | Method                                  | Reactive Target                     | Behaviour                                                                                                           |
| :-------------------------------------------- | :-------------------------------------- | :---------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Short Commands (`command`)**                | `client.sendCommand(input, overrides?)` | `client.lastCommand`                | Ephemeral single-turn requests (command palette `Mod+K`, PTT). Does not append to `turns` or require a `sessionId`. |
| **Long-Lived Conversations (`conversation`)** | `client.sendMessage(input, overrides?)` | `client.turns` & `client.sessionId` | Persistent multi-turn drawer. Generates or reuses `sessionId` across turns.                                         |

Calling `sendCommand` or `sendMessage` aborts any in-flight stream (`AbortController`) before starting the new turn. `clearConversation()` resets `sessionId`, `turns`, `lastCommand`, `surfaces`, `pendingActions`, and `lastError`.

## 3-Tier Approval Model

Every tool and server action declares one `SidekickApprovalTier`:

1. **`read`**: Non-mutating queries and local UI filters (`filterTasks`, `selectTask`). Runs immediately.
2. **`confirm`**: Reversible or low-impact mutations (moving a task to `done`, archiving completed items). The server emits `action_required` (`tier: 'confirm'`) and ends the turn with `finishReason: 'action_pending'`. The UI renders Confirm / Reject buttons.
3. **`explicit`**: High-impact or irreversible mutations (`archiveProject`, resetting a workspace). The server emits `action_required` (`tier: 'explicit'`) with a `confirmationPhrase` (e.g. `"ARCHIVE-ALPHA"`) that the user must enter in `confirmationInput` before submitting.

## Deterministic `POST /action` Execution

Confirmed actions do not round-trip back through the LLM. `client.executeAction(actionId, decision)` posts directly to `POST /action`:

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

`executeAction` moves the pending action from `'pending'` to `'executing'`, then to the validated `SidekickActionResponse` status (`'completed'`, `'rejected'`, or `'failed'`).

## Cache Invalidation (`onInvalidate`)

Both `invalidate` SSE events and `POST /action` responses carrying `invalidate: string[]` call `onInvalidate(keys)` so your data layer (TanStack Query, Pinia, or custom stores) refetches stale records:

```ts
const client = useSidekickClient({
  onInvalidate: (keys) => {
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  },
});
```
