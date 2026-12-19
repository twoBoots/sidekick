import { defineSidekickTools, type SidekickEvent } from '@twoboots/sidekick-core';
import { describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { z } from 'zod';
import { createSidekick } from './registry.js';
import { useSidekickClient } from './useSidekickClient.js';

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

    expect(filterSpy).toHaveBeenCalledWith({ status: 'done' });
    expect(fetchCalls[1].url).toBe('/api/tool-result');
    expect(fetchCalls[1].body).toEqual({
      turnId: 'turn-1',
      callId: 'call-2',
      result: ['task-1', 'task-2'],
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
    expect(client.lastError.value).toBeInstanceOf(Error);

    await client.sendCommand('SSE error', { turnId: 't-err-event' });
    expect(client.status.value).toBe('error');

    await expect(client.executeAction('missing', false)).rejects.toThrow(/status 502/);
    expect(client.lastError.value).toBeInstanceOf(Error);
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
});
