import { describe, expect, it } from 'vitest';
import {
  SidekickActionRequestSchema,
  SidekickActionResponseSchema,
  SidekickEventSchema,
  SidekickStreamRequestSchema,
  SidekickToolResultRequestSchema,
  type SidekickEvent,
} from './events.js';

describe('SidekickEventSchema', () => {
  it('validates all 8 discriminated union event variants', () => {
    const events: SidekickEvent[] = [
      {
        type: 'turn_start',
        turnId: 'turn-1',
        sessionId: 'sess-1',
        mode: 'conversation',
      },
      {
        type: 'spoken',
        turnId: 'turn-1',
        delta: 'Filtering the task board now.',
        final: false,
      },
      {
        type: 'a2ui',
        turnId: 'turn-1',
        message: {
          version: '1.0',
          updateComponents: {
            surfaceId: 'summary',
            components: [{ id: 'stat-1', component: 'StatCard', label: 'Open', value: 4 }],
          },
        },
      },
      {
        type: 'client_tool',
        turnId: 'turn-1',
        callId: 'call-1',
        toolName: 'filterTaskBoard',
        args: { status: 'todo' },
        expectResult: true,
      },
      {
        type: 'invalidate',
        turnId: 'turn-1',
        keys: ['tasks', 'board-metrics'],
      },
      {
        type: 'action_required',
        turnId: 'turn-1',
        actionId: 'act-1',
        tier: 'explicit',
        title: 'Delete Workspace',
        summary: 'Permanently delete the staging workspace.',
        details: { workspaceId: 'ws-1' },
        confirmationPhrase: 'DELETE',
        expiresAt: '2026-12-20T00:00:00.000Z',
      },
      {
        type: 'turn_end',
        turnId: 'turn-1',
        finishReason: 'action_pending',
      },
      {
        type: 'error',
        turnId: 'turn-1',
        code: 'TOOL_TIMEOUT',
        message: 'Client tool did not respond in time.',
        retryable: true,
      },
    ];

    for (const evt of events) {
      const parsed = SidekickEventSchema.safeParse(evt);
      expect(parsed.success).toBe(true);
    }
  });

  it('rejects malformed or unknown event variants', () => {
    expect(SidekickEventSchema.safeParse({ type: 'unknown', turnId: 't1' }).success).toBe(false);
    expect(
      SidekickEventSchema.safeParse({
        type: 'action_required',
        turnId: 't1',
        actionId: 'a1',
        tier: 'read', // read tier cannot require approval
        title: 'No-op',
        summary: 'Invalid tier',
        expiresAt: '2026-12-20T00:00:00Z',
      }).success,
    ).toBe(false);
    expect(
      SidekickEventSchema.safeParse({
        type: 'turn_end',
        turnId: 't1',
        finishReason: 'unknown_reason',
      }).success,
    ).toBe(false);
  });
});

describe('Sidekick request/response envelopes', () => {
  it('validates SidekickStreamRequestSchema and defaults context to {}', () => {
    const commandReq = SidekickStreamRequestSchema.parse({
      mode: 'command',
      turnId: 'turn-cmd-1',
      input: 'Show open tasks',
      activeTools: ['filterTaskBoard'],
    });

    expect(commandReq.context).toEqual({});
    expect(commandReq.sessionId).toBeUndefined();

    const conversationReq = SidekickStreamRequestSchema.parse({
      mode: 'conversation',
      sessionId: 'sess-99',
      turnId: 'turn-conv-2',
      input: 'Archive completed items',
      activeTools: ['archiveCompletedTasks'],
      context: { activeBoard: 'b1' },
    });
    expect(conversationReq.sessionId).toBe('sess-99');
    expect(conversationReq.context).toEqual({ activeBoard: 'b1' });

    expect(
      SidekickStreamRequestSchema.safeParse({
        mode: 'command',
        turnId: '',
        input: 'hi',
        activeTools: [],
      }).success,
    ).toBe(false);
  });

  it('validates SidekickActionRequestSchema and SidekickActionResponseSchema', () => {
    const actionReq = SidekickActionRequestSchema.parse({
      actionId: 'act-1',
      confirmed: true,
      confirmationInput: 'DELETE',
    });
    expect(actionReq.confirmed).toBe(true);

    const actionRes = SidekickActionResponseSchema.parse({
      actionId: 'act-1',
      status: 'completed',
      message: 'Archived 5 tasks.',
      result: { archivedCount: 5 },
      invalidate: ['tasks', 'summary'],
    });
    expect(actionRes.status).toBe('completed');
    expect(actionRes.invalidate).toEqual(['tasks', 'summary']);

    expect(
      SidekickActionResponseSchema.safeParse({
        actionId: 'act-1',
        status: 'pending',
      }).success,
    ).toBe(false);
  });

  it('validates SidekickToolResultRequestSchema', () => {
    const okResult = SidekickToolResultRequestSchema.parse({
      turnId: 'turn-1',
      callId: 'call-1',
      result: { applied: true },
    });
    expect(okResult.result).toEqual({ applied: true });
    expect(okResult.activeTools).toBeUndefined();

    const withActiveTools = SidekickToolResultRequestSchema.parse({
      turnId: 'turn-1',
      callId: 'call-2',
      result: { view: 'analytics' },
      activeTools: ['navigateToView', 'highlightMetric'],
    });
    expect(withActiveTools.activeTools).toEqual(['navigateToView', 'highlightMetric']);

    const errorResult = SidekickToolResultRequestSchema.parse({
      turnId: 'turn-1',
      callId: 'call-1',
      error: 'Board is read-only',
    });
    expect(errorResult.error).toBe('Board is read-only');

    expect(
      SidekickToolResultRequestSchema.safeParse({
        turnId: 'turn-1',
        callId: 'call-3',
        activeTools: [123],
      }).success,
    ).toBe(false);

    expect(
      SidekickToolResultRequestSchema.safeParse({
        turnId: 'turn-1',
        callId: '',
      }).success,
    ).toBe(false);
  });
});
