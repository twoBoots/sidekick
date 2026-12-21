import {
  parseSSEStream,
  SidekickActionResponseSchema,
  type SidekickA2UIEvent,
  type SidekickEvent,
} from '@twoboots/sidekick-core';
import { describe, expect, it } from 'vitest';
import { createMockSidekickFetch } from './mockAgent.js';
import { createWorkspaceStore } from './store.js';

async function collectEvents(response: Response): Promise<SidekickEvent[]> {
  expect(response.status).toBe(200);
  expect(response.body).not.toBeNull();
  const events: SidekickEvent[] = [];
  for await (const frame of parseSSEStream(response.body!)) {
    if (frame.ok) {
      events.push(frame.event);
    }
  }
  return events;
}

describe('mockAgent (createMockSidekickFetch)', () => {
  it('routes navigation intent only when navigateToView is in activeTools', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const allowedRes = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-nav-1',
        input: 'go to analytics',
        activeTools: ['navigateToView', '__proto__', 'unknownTool'],
        context: {},
      }),
    });

    const allowedEvents = await collectEvents(allowedRes);
    expect(
      allowedEvents.some((e) => e.type === 'client_tool' && e.toolName === 'navigateToView'),
    ).toBe(true);
    expect(allowedEvents.at(-1)).toEqual({
      type: 'turn_end',
      turnId: 'turn-nav-1',
      finishReason: 'stop',
    });

    const blockedRes = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-nav-2',
        input: 'go to board',
        activeTools: ['filterTasks'],
        context: {},
      }),
    });
    const blockedEvents = await collectEvents(blockedRes);
    expect(blockedEvents.some((e) => e.type === 'client_tool')).toBe(false);
  });

  it('routes filter intents with client_tool and A2UI v1.0 MetricCard + JSON pointer dataModel', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const res = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-filter-1',
        input: 'filter done',
        activeTools: ['navigateToView', 'filterTasks', 'createTask'],
        context: {},
      }),
    });

    const events = await collectEvents(res);
    const toolEvent = events.find((e) => e.type === 'client_tool');
    expect(toolEvent).toMatchObject({
      type: 'client_tool',
      toolName: 'filterTasks',
      args: { status: 'done' },
    });

    const a2uiEvents = events.filter((e): e is SidekickA2UIEvent => e.type === 'a2ui');
    expect(a2uiEvents).toHaveLength(2);
    expect(a2uiEvents[0].message).toMatchObject({
      version: '1.0',
      updateComponents: {
        surfaceId: 'playground-surface',
        components: [
          { id: 'root', component: 'StackLayout' },
          {
            id: 'filter-metric',
            component: 'MetricCard',
            value: { '@path': '/stats/visible' },
          },
          { id: 'filter-banner', component: 'InfoBanner' },
        ],
      },
    });
    expect(a2uiEvents[1].message).toEqual({
      version: '1.0',
      updateDataModel: {
        surfaceId: 'playground-surface',
        path: '/stats/visible',
        value: 2,
      },
    });
  });

  it('routes add task intent with createTask tool and cache invalidation', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const res = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'conversation',
        sessionId: 'sess-1',
        turnId: 'turn-add-1',
        input: 'add task Ship playground demo',
        activeTools: ['navigateToView', 'filterTasks', 'createTask'],
        context: {},
      }),
    });

    const events = await collectEvents(res);
    expect(events.find((e) => e.type === 'client_tool')).toMatchObject({
      toolName: 'createTask',
      args: { title: 'Ship playground demo' },
    });
    expect(events.find((e) => e.type === 'invalidate')).toMatchObject({
      keys: ['tasks:list'],
    });
  });

  it('handles confirm-tier archive action_required and deterministic POST /action execution', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const streamRes = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-archive-1',
        input: 'archive',
        activeTools: ['navigateToView', 'filterTasks'],
        context: {},
      }),
    });

    const events = await collectEvents(streamRes);
    const actionEvent = events.find((e) => e.type === 'action_required');
    expect(actionEvent).toMatchObject({
      type: 'action_required',
      tier: 'confirm',
      title: 'Archive completed tasks',
    });
    expect(events.at(-1)).toMatchObject({
      type: 'turn_end',
      finishReason: 'action_pending',
    });

    const actionId = actionEvent?.type === 'action_required' ? actionEvent.actionId : '';
    const actionRes = await mockFetch('/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionId,
        confirmed: true,
      }),
    });

    expect(actionRes.status).toBe(200);
    const parsedAction = SidekickActionResponseSchema.parse(await actionRes.json());
    expect(parsedAction.status).toBe('completed');
    expect(parsedAction.invalidate).toEqual(['tasks:list']);
    expect(store.tasks.value.every((task) => task.status !== 'done')).toBe(true);
    expect(store.tasks.value).toHaveLength(2);
  });

  it('rejects action when confirmed is false and enforces explicit phrase RESET', async () => {
    const store = createWorkspaceStore();
    store.addTask('Temporary task');
    store.setView('analytics');
    const mockFetch = createMockSidekickFetch(store);

    const resetStream = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-reset-1',
        input: 'reset',
        activeTools: ['navigateToView'],
        context: {},
      }),
    });

    const resetEvents = await collectEvents(resetStream);
    const actionEvent = resetEvents.find((e) => e.type === 'action_required');
    expect(actionEvent).toMatchObject({
      type: 'action_required',
      tier: 'explicit',
      title: 'Reset workspace',
      confirmationPhrase: 'RESET',
    });

    const actionId = actionEvent?.type === 'action_required' ? actionEvent.actionId : '';

    // Wrong phrase fails without mutating store
    const wrongPhraseRes = await mockFetch('/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionId,
        confirmed: true,
        confirmationInput: 'wrong',
      }),
    });
    const wrongParsed = SidekickActionResponseSchema.parse(await wrongPhraseRes.json());
    expect(wrongParsed.status).toBe('failed');
    expect(store.tasks.value).toHaveLength(5);

    // Exact phrase resets workspace
    const okRes = await mockFetch('/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionId,
        confirmed: true,
        confirmationInput: 'RESET',
      }),
    });
    const okParsed = SidekickActionResponseSchema.parse(await okRes.json());
    expect(okParsed.status).toBe('completed');
    expect(okParsed.invalidate).toEqual(['tasks:list']);
    expect(store.tasks.value).toHaveLength(4);
    expect(store.activeView.value).toBe('board');

    // Rejection path
    const archiveStream = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-archive-reject',
        input: 'archive',
        activeTools: ['navigateToView'],
        context: {},
      }),
    });
    const archiveEvents = await collectEvents(archiveStream);
    const archiveAction = archiveEvents.find((e) => e.type === 'action_required');
    const archiveActionId = archiveAction?.type === 'action_required' ? archiveAction.actionId : '';

    const rejectRes = await mockFetch('/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionId: archiveActionId,
        confirmed: false,
      }),
    });
    const rejectParsed = SidekickActionResponseSchema.parse(await rejectRes.json());
    expect(rejectParsed.status).toBe('rejected');
    expect(store.tasks.value).toHaveLength(4);
  });

  it('validates POST /tool-result payloads', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const res = await mockFetch('/tool-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turnId: 'turn-1',
        callId: 'call-1',
        result: { ok: true },
        activeTools: ['navigateToView', 'highlightMetric'],
      }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('continues an open SSE turn after POST /tool-result reports a newly mounted tool', async () => {
    const store = createWorkspaceStore();
    const mockFetch = createMockSidekickFetch(store);

    const res = await mockFetch('/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'command',
        turnId: 'turn-inspect-1',
        input: 'inspect done',
        activeTools: ['navigateToView', 'filterTasks', 'createTask'],
        context: {},
      }),
    });

    expect(res.status).toBe(200);
    expect(res.body).not.toBeNull();

    const received: SidekickEvent[] = [];
    for await (const frame of parseSSEStream(res.body!)) {
      if (!frame.ok) {
        continue;
      }
      received.push(frame.event);
      if (
        frame.event.type === 'client_tool' &&
        frame.event.toolName === 'navigateToView' &&
        frame.event.expectResult === true
      ) {
        const postRes = await mockFetch('/tool-result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            turnId: frame.event.turnId,
            callId: frame.event.callId,
            result: { activeView: 'analytics' },
            activeTools: ['navigateToView', 'highlightMetric'],
          }),
        });
        expect(postRes.status).toBe(200);
      }
    }

    const toolCalls = received.filter((event) => event.type === 'client_tool');
    expect(toolCalls).toHaveLength(2);
    expect(toolCalls[0]).toMatchObject({
      toolName: 'navigateToView',
      args: { view: 'analytics' },
      expectResult: true,
    });
    expect(toolCalls[1]).toMatchObject({
      toolName: 'highlightMetric',
      args: { metric: 'done' },
    });
    expect(received.at(-1)).toEqual({
      type: 'turn_end',
      turnId: 'turn-inspect-1',
      finishReason: 'stop',
    });
  });
});
