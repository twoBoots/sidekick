import { defineSidekickTools, type SidekickEvent } from '@twoboots/sidekick-core';
import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, effectScope, h, ref } from 'vue';
import { z } from 'zod';
import { createSidekick } from './registry.js';
import {
  isSidekickClientError,
  SidekickClientError,
  useSidekickClient,
} from './useSidekickClient.js';
import { useSidekickTool } from './useSidekickTool.js';

const clientTools = defineSidekickTools({
  filterBoard: {
    description: 'Filter board tasks.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['todo', 'done']),
    }),
  },
  readSelection: {
    description: 'Return selected IDs.',
    scope: 'view',
    tier: 'read',
    input: z.object({}),
  },
});

function createSSEStream(
  events: SidekickEvent[],
  extraFrames: string[] = [],
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      for (const frame of extraFrames) {
        controller.enqueue(encoder.encode(frame));
      }
      controller.close();
    },
  });
}

describe('useSidekickClient', () => {
  it('sends command turns ephemerally, advertises only activeTools + lazy context, and handles all events', async () => {
    const sidekick = createSidekick();
    const filterSpy = vi.fn().mockResolvedValue({ ok: true });
    const readSpy = vi.fn().mockReturnValue(['task-1', 'task-2']);
    sidekick.registerTool(clientTools.tools.filterBoard, filterSpy);
    sidekick.registerTool(clientTools.tools.readSelection, readSpy);
    sidekick.registerContext('workspace', () => ({ id: 'ws-42' }));

    const onInvalidate = vi.fn();
    const fetchCalls: {
      url: string;
      body: Record<string, unknown>;
      headers: HeadersInit | undefined;
    }[] = [];

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      fetchCalls.push({ url, body, headers: init?.headers });

      if (url === '/api/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: String(body.turnId), mode: 'command' },
            { type: 'spoken', turnId: String(body.turnId), delta: 'Filtered ', final: false },
            { type: 'spoken', turnId: String(body.turnId), delta: 'done.', final: true },
            {
              type: 'a2ui',
              turnId: String(body.turnId),
              message: {
                version: '1.0',
                updateComponents: {
                  surfaceId: 'summary',
                  components: [{ id: 'root', component: 'StatCard', count: { '@path': '/count' } }],
                },
              },
            },
            {
              type: 'a2ui',
              turnId: String(body.turnId),
              message: {
                version: '1.0',
                updateDataModel: {
                  surfaceId: 'summary',
                  path: '/count',
                  value: 5,
                },
              },
            },
            {
              type: 'client_tool',
              turnId: String(body.turnId),
              callId: 'call-1',
              toolName: 'filterBoard',
              args: { status: 'done' },
            },
            {
              type: 'client_tool',
              turnId: String(body.turnId),
              callId: 'call-2',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            {
              type: 'invalidate',
              turnId: String(body.turnId),
              keys: ['tasks:list'],
            },
            {
              type: 'action_required',
              turnId: String(body.turnId),
              actionId: 'act-1',
              tier: 'confirm',
              title: 'Archive tasks',
              summary: 'Archive 5 completed tasks.',
              expiresAt: '2026-12-20T00:00:00Z',
            },
            {
              type: 'turn_end',
              turnId: String(body.turnId),
              finishReason: 'action_pending',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/api/tool-result') {
        return new Response('{}', { status: 200 });
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      streamEndpoint: '/api/stream',
      toolResultEndpoint: '/api/tool-result',
      fetch: mockFetch as typeof globalThis.fetch,
      headers: () => ({ Authorization: 'Bearer tok' }),
      onInvalidate,
    });

    await client.sendCommand('Show done tasks', { turnId: 'turn-1' });

    expect(client.status.value).toBe('idle');
    expect(client.sessionId.value).toBeUndefined();
    expect(client.turns.value).toHaveLength(0);
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-1',
      mode: 'command',
      text: 'Filtered done.',
      final: true,
      finishReason: 'action_pending',
    });

    expect(fetchCalls[0].body).toEqual({
      mode: 'command',
      turnId: 'turn-1',
      input: 'Show done tasks',
      activeTools: ['filterBoard', 'readSelection'],
      context: { workspace: { id: 'ws-42' } },
    });
    expect(fetchCalls[0].headers).toMatchObject({ Authorization: 'Bearer tok' });

    expect(filterSpy).toHaveBeenCalledWith({ status: 'done' }, { signal: expect.any(AbortSignal) });
    expect(fetchCalls[1].url).toBe('/api/tool-result');
    expect(fetchCalls[1].body).toEqual({
      turnId: 'turn-1',
      callId: 'call-2',
      result: ['task-1', 'task-2'],
      activeTools: ['filterBoard', 'readSelection'],
    });

    expect(onInvalidate).toHaveBeenCalledWith(['tasks:list']);
    expect(client.surfaces.value.get('summary')?.dataModel).toEqual({ count: 5 });
    expect(client.pendingActions.value).toHaveLength(1);
    expect(client.pendingActions.value[0].status).toBe('pending');
  });

  it('supports persistent conversation turns, custom onToolResult, and deterministic executeAction', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['a']);
    const onToolResult = vi.fn().mockResolvedValue(undefined);
    const onInvalidate = vi.fn();

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream') {
        return new Response(
          createSSEStream([
            {
              type: 'turn_start',
              turnId: String(body.turnId),
              sessionId: 'sess-server',
              mode: 'conversation',
            },
            {
              type: 'client_tool',
              turnId: String(body.turnId),
              callId: 'c1',
              toolName: 'missingTool',
              args: {},
              expectResult: true,
            },
            {
              type: 'action_required',
              turnId: String(body.turnId),
              actionId: 'act-9',
              tier: 'explicit',
              title: 'Delete project',
              summary: 'Irreversible delete',
              confirmationPhrase: 'DELETE',
              expiresAt: '2026-12-20T00:00:00Z',
            },
            { type: 'turn_end', turnId: String(body.turnId), finishReason: 'action_pending' },
          ]),
          { status: 200 },
        );
      }

      if (url === '/action') {
        expect(body).toEqual({
          actionId: 'act-9',
          confirmed: true,
          confirmationInput: 'DELETE',
          sessionId: 'sess-server',
        });
        return new Response(
          JSON.stringify({
            actionId: 'act-9',
            status: 'completed',
            message: 'Deleted',
            invalidate: ['projects'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response('Unexpected', { status: 500 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
      onToolResult,
      onInvalidate,
    });

    await client.sendMessage('Delete project', { turnId: 't-conv-1' });
    expect(client.sessionId.value).toBe('sess-server');
    expect(onToolResult).toHaveBeenCalledWith(
      expect.objectContaining({
        turnId: 't-conv-1',
        callId: 'c1',
        error: expect.stringContaining('not registered'),
      }),
    );

    const actionRes = await client.executeAction('act-9', {
      confirmed: true,
      confirmationInput: 'DELETE',
    });
    expect(actionRes.status).toBe('completed');
    expect(client.pendingActions.value[0].status).toBe('completed');
    expect(onInvalidate).toHaveBeenCalledWith(['projects']);

    client.clearConversation();
    expect(client.sessionId.value).toBeUndefined();
    expect(client.turns.value).toEqual([]);
    expect(client.pendingActions.value).toEqual([]);
    expect(client.surfaces.value.size).toBe(0);
  });

  it('aborts active stream on cancel() and scope disposal', async () => {
    const sidekick = createSidekick();
    let capturedSignal: AbortSignal | null | undefined;

    const hangingFetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    });

    const scope = effectScope();
    const client = scope.run(() =>
      useSidekickClient({
        sidekick,
        fetch: hangingFetch as typeof globalThis.fetch,
      }),
    )!;

    const pending = client.sendCommand('Hang forever', { turnId: 't-hang' });
    expect(client.status.value).toBe('streaming');
    expect(capturedSignal?.aborted).toBe(false);

    client.cancel();
    await pending;

    expect(capturedSignal?.aborted).toBe(true);
    expect(client.status.value).toBe('idle');
    expect(client.turns.value).toHaveLength(0);
    expect(client.lastCommand.value?.finishReason).toBe('cancelled');

    const pending2 = client.sendCommand('Hang again', { turnId: 't-hang-2' });
    scope.stop();
    await pending2;
    expect(client.status.value).toBe('idle');
  });

  it('handles HTTP errors, SSE error events, malformed SSE frames, and failed actions', async () => {
    const sidekick = createSidekick();
    const errorFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(
          createSSEStream(
            [
              {
                type: 'error',
                turnId: 't-err-event',
                code: 'RATE_LIMIT',
                message: 'Too many requests',
                retryable: true,
              },
            ],
            ['data: {not valid json\n\n'],
          ),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));

    const client = useSidekickClient({
      sidekick,
      fetch: errorFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Fail 500', { turnId: 't-500' });
    expect(client.status.value).toBe('error');
    expect(client.lastError.value).toBeInstanceOf(SidekickClientError);
    expect(isSidekickClientError(client.lastError.value)).toBe(true);
    if (isSidekickClientError(client.lastError.value)) {
      expect(client.lastError.value.code).toBe('stream_http_error');
      expect(client.lastError.value.status).toBe(500);
    }

    await client.sendCommand('SSE error', { turnId: 't-err-event' });
    expect(client.status.value).toBe('error');
    expect(isSidekickClientError(client.lastError.value)).toBe(false);

    await expect(client.executeAction('missing', false)).rejects.toThrow(/status 502/);
    expect(client.lastError.value).toBeInstanceOf(SidekickClientError);
    if (isSidekickClientError(client.lastError.value)) {
      expect(client.lastError.value.code).toBe('action_http_error');
      expect(client.lastError.value.status).toBe(502);
    }
  });

  it('handles boolean executeAction, action upsert, error without turnId, and failed tool-result POST', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['x']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/stream') {
        return new Response(
          createSSEStream([
            {
              type: 'action_required',
              turnId: 't-1',
              actionId: 'a-1',
              tier: 'confirm',
              title: 'First',
              summary: 'First summary',
              details: { count: 1 },
              expiresAt: '2026-12-20T00:00:00Z',
            },
            {
              type: 'action_required',
              turnId: 't-1',
              actionId: 'a-1',
              tier: 'confirm',
              title: 'Updated',
              summary: 'Updated summary',
              expiresAt: '2026-12-20T00:00:00Z',
            },
            {
              type: 'client_tool',
              turnId: 't-1',
              callId: 'call-fail',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            {
              type: 'error',
              code: 'UPSTREAM',
              message: 'Upstream failed',
              retryable: false,
            },
          ]),
          { status: 200 },
        );
      }
      if (url === '/tool-result') {
        return new Response('Fail', { status: 500 });
      }
      if (url === '/action') {
        return new Response(
          JSON.stringify({
            actionId: 'a-1',
            status: 'rejected',
            result: null,
          }),
          { status: 200 },
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
      headers: { 'X-Client': 'sidekick' },
    });

    await client.sendMessage('Run', { turnId: 't-1', sessionId: 'explicit-sess' });
    expect(client.sessionId.value).toBe('explicit-sess');
    expect(client.status.value).toBe('error');
    expect(client.pendingActions.value).toHaveLength(1);
    expect(client.pendingActions.value[0].title).toBe('Updated');

    const res = await client.executeAction('a-1', false);
    expect(res.status).toBe('rejected');
    expect(client.pendingActions.value[0].status).toBe('rejected');
  });

  it('reports activeTools after nextTick when a handler mounts or unmounts components', async () => {
    const dynamicTools = defineSidekickTools({
      openDetail: {
        description: 'Mount detail panel.',
        scope: 'app',
        tier: 'read',
        input: z.object({}),
      },
      closeSidebar: {
        description: 'Unmount sidebar panel.',
        scope: 'app',
        tier: 'read',
        input: z.object({}),
      },
      toolB: {
        description: 'Detail panel tool.',
        scope: 'view',
        tier: 'read',
        input: z.object({}),
      },
      toolC: {
        description: 'Sidebar tool.',
        scope: 'view',
        tier: 'read',
        input: z.object({}),
      },
    });

    const sidekick = createSidekick();
    const showDetail = ref(false);
    const showSidebar = ref(true);

    const DetailPanel = defineComponent({
      name: 'DetailPanel',
      setup() {
        useSidekickTool(dynamicTools.tools.toolB, () => ({ b: true }), { sidekick });
        return () => h('div', 'detail');
      },
    });

    const SidebarPanel = defineComponent({
      name: 'SidebarPanel',
      setup() {
        useSidekickTool(dynamicTools.tools.toolC, () => ({ c: true }), { sidekick });
        return () => h('div', 'sidebar');
      },
    });

    const Host = defineComponent({
      name: 'Host',
      setup() {
        useSidekickTool(
          dynamicTools.tools.openDetail,
          () => {
            showDetail.value = true;
            return { opened: true };
          },
          { sidekick },
        );
        useSidekickTool(
          dynamicTools.tools.closeSidebar,
          () => {
            showSidebar.value = false;
            return { closed: true };
          },
          { sidekick },
        );
        return () =>
          h('div', [
            showDetail.value ? h(DetailPanel) : null,
            showSidebar.value ? h(SidebarPanel) : null,
          ]);
      },
    });

    render(Host);

    const toolResults: Record<string, unknown>[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (url === '/stream') {
        const turnId = String(body.turnId);
        const toolName = turnId === 'turn-mount' ? 'openDetail' : 'closeSidebar';
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId, mode: 'command' },
            {
              type: 'client_tool',
              turnId,
              callId: `call-${turnId}`,
              toolName,
              args: {},
              expectResult: true,
            },
            { type: 'turn_end', turnId, finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }
      if (url === '/tool-result') {
        toolResults.push(body);
        return new Response('{}', { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Open detail', { turnId: 'turn-mount' });
    expect(toolResults[0]).toMatchObject({
      turnId: 'turn-mount',
      callId: 'call-turn-mount',
      result: { opened: true },
    });
    expect(toolResults[0].activeTools).toContain('toolB');
    expect(toolResults[0].activeTools).toContain('toolC');

    await client.sendCommand('Close sidebar', { turnId: 'turn-unmount' });
    expect(toolResults[1]).toMatchObject({
      turnId: 'turn-unmount',
      callId: 'call-turn-unmount',
      result: { closed: true },
    });
    expect(toolResults[1].activeTools).toContain('toolB');
    expect(toolResults[1].activeTools).not.toContain('toolC');
  });

  it('continues a turn on a text/event-stream response from POST /tool-result', async () => {
    const sidekick = createSidekick();
    const readSpy = vi.fn().mockReturnValue(['task-9']);
    sidekick.registerTool(clientTools.tools.readSelection, readSpy);
    const onInvalidate = vi.fn();

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: String(body.turnId), mode: 'command' },
            {
              type: 'client_tool',
              turnId: String(body.turnId),
              callId: 'call-handoff-1',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result') {
        expect(body).toMatchObject({
          turnId: 'turn-cont-1',
          callId: 'call-handoff-1',
          result: ['task-9'],
          activeTools: ['readSelection'],
        });
        return new Response(
          createSSEStream([
            {
              type: 'spoken',
              turnId: 'turn-cont-1',
              delta: 'Found 1 selected task.',
              final: true,
            },
            {
              type: 'invalidate',
              turnId: 'turn-cont-1',
              keys: ['selection'],
            },
            {
              type: 'turn_end',
              turnId: 'turn-cont-1',
              finishReason: 'stop',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
        );
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
      onInvalidate,
    });

    await client.sendCommand('What is selected?', { turnId: 'turn-cont-1' });

    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(onInvalidate).toHaveBeenCalledWith(['selection']);
    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-cont-1',
      text: 'Found 1 selected task.',
      final: true,
      finishReason: 'stop',
    });
  });

  it('chains two client_tool calls across sequential tool-result continuation streams in one turn', async () => {
    const sidekick = createSidekick();
    const executionOrder: string[] = [];
    sidekick.registerTool(clientTools.tools.readSelection, () => {
      executionOrder.push('readSelection');
      return ['task-1'];
    });
    sidekick.registerTool(clientTools.tools.filterBoard, ({ status }) => {
      executionOrder.push(`filterBoard:${status}`);
      return { filtered: status };
    });

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream') {
        return new Response(
          createSSEStream([
            {
              type: 'turn_start',
              turnId: 'turn-chain-1',
              sessionId: 'sess-chain',
              mode: 'conversation',
            },
            {
              type: 'client_tool',
              turnId: 'turn-chain-1',
              callId: 'call-a',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-a') {
        return new Response(
          createSSEStream([
            {
              type: 'client_tool',
              turnId: 'turn-chain-1',
              callId: 'call-b',
              toolName: 'filterBoard',
              args: { status: 'done' },
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-b') {
        return new Response(
          createSSEStream([
            {
              type: 'spoken',
              turnId: 'turn-chain-1',
              delta: 'Read selection and filtered done.',
              final: true,
            },
            {
              type: 'turn_end',
              turnId: 'turn-chain-1',
              finishReason: 'stop',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      return new Response('Unexpected', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendMessage('Inspect and filter', { turnId: 'turn-chain-1' });

    expect(executionOrder).toEqual(['readSelection', 'filterBoard:done']);
    expect(client.turns.value).toHaveLength(1);
    expect(client.turns.value[0]).toMatchObject({
      turnId: 'turn-chain-1',
      text: 'Read selection and filtered done.',
      final: true,
      finishReason: 'stop',
    });
  });

  it('aborts an in-flight tool-result continuation on cancel() and marks the turn cancelled', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    let continuationSignal: AbortSignal | null | undefined;
    let notifyToolResultStarted!: () => void;
    const toolResultStarted = new Promise<void>((resolve) => {
      notifyToolResultStarted = resolve;
    });

    const mockFetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/stream') {
        return Promise.resolve(
          new Response(
            createSSEStream([
              { type: 'turn_start', turnId: 'turn-cancel-cont', mode: 'command' },
              {
                type: 'client_tool',
                turnId: 'turn-cancel-cont',
                callId: 'call-hang',
                toolName: 'readSelection',
                args: {},
                expectResult: true,
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
          ),
        );
      }

      if (url === '/tool-result') {
        continuationSignal = init?.signal;
        notifyToolResultStarted();
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      }

      return Promise.resolve(new Response('Not Found', { status: 404 }));
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    const pending = client.sendCommand('Cancel continuation', { turnId: 'turn-cancel-cont' });
    await toolResultStarted;

    expect(continuationSignal?.aborted).toBe(false);
    client.cancel();
    await pending;

    expect(continuationSignal?.aborted).toBe(true);
    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-cancel-cont',
      finishReason: 'cancelled',
      final: true,
    });
  });

  it('preserves held-open /stream behaviour when POST /tool-result returns 204 No Content', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-204', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-204',
              callId: 'call-204',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            { type: 'spoken', turnId: 'turn-204', delta: 'Held open reply.', final: true },
            { type: 'turn_end', turnId: 'turn-204', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }
      if (url === '/tool-result') {
        return new Response(null, { status: 204 });
      }
      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Held open', { turnId: 'turn-204' });

    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-204',
      text: 'Held open reply.',
      final: true,
      finishReason: 'stop',
    });
  });

  it('records creating turnId on A2UI surfaces across main turns, continuations, and later-turn updates', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream' && body.turnId === 'turn-s1') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-s1', sessionId: 'sess-s', mode: 'conversation' },
            { type: 'spoken', turnId: 'turn-s1', delta: 'Here is the card.', final: true },
            {
              type: 'a2ui',
              turnId: 'turn-s1',
              message: {
                version: '1.0',
                updateComponents: {
                  surfaceId: 'surface-main',
                  components: [{ id: 'root', component: 'Card', title: 'Main' }],
                },
              },
            },
            {
              type: 'client_tool',
              turnId: 'turn-s1',
              callId: 'call-s1',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-s1') {
        return new Response(
          createSSEStream([
            {
              type: 'a2ui',
              turnId: 'turn-s1',
              message: {
                version: '1.0',
                updateComponents: {
                  surfaceId: 'surface-cont',
                  components: [{ id: 'root', component: 'Card', title: 'Continuation' }],
                },
              },
            },
            { type: 'turn_end', turnId: 'turn-s1', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/stream' && body.turnId === 'turn-s2') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-s2', sessionId: 'sess-s', mode: 'conversation' },
            {
              type: 'a2ui',
              turnId: 'turn-s2',
              message: {
                version: '1.0',
                updateDataModel: {
                  surfaceId: 'surface-main',
                  path: '/count',
                  value: 99,
                },
              },
            },
            { type: 'turn_end', turnId: 'turn-s2', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendMessage('Show cards', { turnId: 'turn-s1' });
    expect(client.surfaces.value.get('surface-main')?.turnId).toBe('turn-s1');
    expect(client.surfaces.value.get('surface-cont')?.turnId).toBe('turn-s1');

    await client.sendMessage('Update first card', { turnId: 'turn-s2' });
    expect(client.surfaces.value.get('surface-main')?.turnId).toBe('turn-s1');
    expect(client.surfaces.value.get('surface-main')?.dataModel).toEqual({ count: 99 });
  });

  it('aborts a running client tool handler signal on cancel() and skips POST /tool-result', async () => {
    const sidekick = createSidekick();
    let capturedSignal: AbortSignal | undefined;
    let notifyHandlerStarted!: () => void;
    const handlerStarted = new Promise<void>((resolve) => {
      notifyHandlerStarted = resolve;
    });

    sidekick.registerTool(clientTools.tools.readSelection, (_args, { signal }) => {
      capturedSignal = signal;
      notifyHandlerStarted();
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('Tool aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const toolResultSpy = vi.fn();
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-abort-tool', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-abort-tool',
              callId: 'call-slow',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }
      if (url === '/tool-result') {
        toolResultSpy();
        return new Response(null, { status: 204 });
      }
      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    const pending = client.sendCommand('Slow tool', { turnId: 'turn-abort-tool' });
    await handlerStarted;

    expect(capturedSignal?.aborted).toBe(false);
    client.cancel();
    await pending;

    expect(capturedSignal?.aborted).toBe(true);
    expect(toolResultSpy).not.toHaveBeenCalled();
    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-abort-tool',
      finishReason: 'cancelled',
      final: true,
    });
  });

  it('gives a client tool handler an unaborted signal when it completes before cancel', async () => {
    const sidekick = createSidekick();
    let signalWasAborted: boolean | undefined;

    sidekick.registerTool(clientTools.tools.readSelection, (_args, { signal }) => {
      signalWasAborted = signal.aborted;
      return ['task-1'];
    });

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-fast', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-fast',
              callId: 'call-fast',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            { type: 'turn_end', turnId: 'turn-fast', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }
      if (url === '/tool-result') {
        return new Response(null, { status: 204 });
      }
      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Fast tool', { turnId: 'turn-fast' });
    expect(signalWasAborted).toBe(false);
    client.cancel();
    expect(signalWasAborted).toBe(false);
  });

  it('splits spoken blocks after final: true around a client_tool and joins text with a blank line', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/stream') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-blocks-1', mode: 'command' },
            { type: 'spoken', turnId: 'turn-blocks-1', delta: 'Checking ', final: false },
            { type: 'spoken', turnId: 'turn-blocks-1', delta: 'the board.', final: true },
            {
              type: 'client_tool',
              turnId: 'turn-blocks-1',
              callId: 'call-b1',
              toolName: 'readSelection',
              args: {},
            },
            { type: 'spoken', turnId: 'turn-blocks-1', delta: 'One task ', final: false },
            { type: 'spoken', turnId: 'turn-blocks-1', delta: 'is selected.', final: true },
            { type: 'turn_end', turnId: 'turn-blocks-1', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Check board', { turnId: 'turn-blocks-1' });
    expect(client.lastCommand.value?.blocks).toEqual([
      'Checking the board.',
      'One task is selected.',
    ]);
    expect(client.lastCommand.value?.text).toBe('Checking the board.\n\nOne task is selected.');
  });

  it('splits spoken blocks across a /tool-result continuation and keeps non-final streams unchanged', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream' && body.turnId === 'turn-blocks-cont') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-blocks-cont', mode: 'conversation' },
            {
              type: 'spoken',
              turnId: 'turn-blocks-cont',
              delta: 'Opening the panel now.',
              final: true,
            },
            {
              type: 'client_tool',
              turnId: 'turn-blocks-cont',
              callId: 'call-b2',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-b2') {
        return new Response(
          createSSEStream([
            {
              type: 'spoken',
              turnId: 'turn-blocks-cont',
              delta: 'Task 1 is ready.',
              final: true,
            },
            { type: 'turn_end', turnId: 'turn-blocks-cont', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/stream' && body.turnId === 'turn-nofinal') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-nofinal', mode: 'command' },
            { type: 'spoken', turnId: 'turn-nofinal', delta: 'Part A ', final: false },
            { type: 'spoken', turnId: 'turn-nofinal', delta: 'Part B', final: false },
            { type: 'turn_end', turnId: 'turn-nofinal', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendMessage('Open panel', { turnId: 'turn-blocks-cont' });
    expect(client.turns.value[0]?.blocks).toEqual(['Opening the panel now.', 'Task 1 is ready.']);
    expect(client.turns.value[0]?.text).toBe('Opening the panel now.\n\nTask 1 is ready.');

    await client.sendCommand('No final', { turnId: 'turn-nofinal' });
    expect(client.lastCommand.value?.blocks).toEqual(['Part A Part B']);
    expect(client.lastCommand.value?.text).toBe('Part A Part B');
  });

  it('keeps a continuation stop or error ending when the earlier stream ends with action_pending', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream') {
        const turnId = String(body.turnId);
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId, mode: 'command' },
            {
              type: 'client_tool',
              turnId,
              callId: `call-${turnId}`,
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            { type: 'turn_end', turnId, finishReason: 'action_pending' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.turnId === 'turn-cont-stop') {
        return new Response(
          createSSEStream([
            { type: 'spoken', turnId: 'turn-cont-stop', delta: 'Done.', final: true },
            { type: 'turn_end', turnId: 'turn-cont-stop', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.turnId === 'turn-cont-error') {
        return new Response(
          createSSEStream([
            {
              type: 'error',
              turnId: 'turn-cont-error',
              code: 'MODEL_FAIL',
              message: 'Model failed mid-continuation.',
              retryable: false,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Stop case', { turnId: 'turn-cont-stop' });
    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-cont-stop',
      text: 'Done.',
      finishReason: 'stop',
      final: true,
    });

    await client.sendCommand('Error case', { turnId: 'turn-cont-error' });
    expect(client.status.value).toBe('error');
    expect(client.lastCommand.value?.finishReason).toBeUndefined();
    expect(client.lastCommand.value?.error).toMatchObject({
      type: 'error',
      code: 'MODEL_FAIL',
    });
  });

  it('marks a continuation that closes without turn_end or error as cut short, and lets the last chained continuation win', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);
    sidekick.registerTool(clientTools.tools.filterBoard, ({ status }) => ({ status }));

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

      if (url === '/stream' && body.turnId === 'turn-truncated') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-truncated', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-truncated',
              callId: 'call-trunc',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            { type: 'turn_end', turnId: 'turn-truncated', finishReason: 'action_pending' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-trunc') {
        return new Response(
          createSSEStream([
            { type: 'spoken', turnId: 'turn-truncated', delta: 'Partial...', final: false },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/stream' && body.turnId === 'turn-two-handoffs') {
        return new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-two-handoffs', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-two-handoffs',
              callId: 'call-1',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
            { type: 'turn_end', turnId: 'turn-two-handoffs', finishReason: 'action_pending' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-1') {
        return new Response(
          createSSEStream([
            {
              type: 'client_tool',
              turnId: 'turn-two-handoffs',
              callId: 'call-2',
              toolName: 'filterBoard',
              args: { status: 'done' },
              expectResult: true,
            },
            { type: 'turn_end', turnId: 'turn-two-handoffs', finishReason: 'action_pending' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      if (url === '/tool-result' && body.callId === 'call-2') {
        return new Response(
          createSSEStream([
            { type: 'spoken', turnId: 'turn-two-handoffs', delta: 'All set.', final: true },
            { type: 'turn_end', turnId: 'turn-two-handoffs', finishReason: 'stop' },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        );
      }

      return new Response('Not Found', { status: 404 });
    });

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Truncated', { turnId: 'turn-truncated' });
    expect(client.status.value).toBe('error');
    expect(client.lastCommand.value?.finishReason).toBeUndefined();
    expect(client.lastCommand.value?.error).toBeInstanceOf(SidekickClientError);
    expect(isSidekickClientError(client.lastCommand.value?.error)).toBe(true);
    if (isSidekickClientError(client.lastCommand.value?.error)) {
      expect(client.lastCommand.value.error.code).toBe('continuation_interrupted');
      expect(client.lastCommand.value.error.message).toBe(
        'Continuation stream closed before turn_end.',
      );
    }
    expect(client.lastCommand.value?.final).toBe(true);

    await client.sendCommand('Two handoffs', { turnId: 'turn-two-handoffs' });
    expect(client.status.value).toBe('idle');
    expect(client.lastCommand.value).toMatchObject({
      turnId: 'turn-two-handoffs',
      text: 'All set.',
      finishReason: 'stop',
      final: true,
    });
  });

  it('distinguishes tool_result_http_error and network failures cleanly', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(clientTools.tools.readSelection, () => ['task-1']);

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          createSSEStream([
            { type: 'turn_start', turnId: 'turn-tr-500', mode: 'command' },
            {
              type: 'client_tool',
              turnId: 'turn-tr-500',
              callId: 'call-tr-500',
              toolName: 'readSelection',
              args: {},
              expectResult: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        ),
      )
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const client = useSidekickClient({
      sidekick,
      fetch: mockFetch as typeof globalThis.fetch,
    });

    await client.sendCommand('Tool result 502', { turnId: 'turn-tr-500' });
    expect(client.status.value).toBe('error');
    expect(isSidekickClientError(client.lastError.value)).toBe(true);
    if (isSidekickClientError(client.lastError.value)) {
      expect(client.lastError.value.code).toBe('tool_result_http_error');
      expect(client.lastError.value.status).toBe(502);
    }

    await client.sendCommand('Network down', { turnId: 'turn-net' });
    expect(client.status.value).toBe('error');
    expect(client.lastError.value).toBeInstanceOf(TypeError);
    expect(isSidekickClientError(client.lastError.value)).toBe(false);
  });
});
