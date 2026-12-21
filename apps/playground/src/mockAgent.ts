import {
  SidekickActionRequestSchema,
  SidekickStreamRequestSchema,
  SidekickToolResultRequestSchema,
  type SidekickActionResponse,
  type SidekickEvent,
  type SidekickToolResultRequest,
} from '@twoboots/sidekick-core';
import type { AnalyticsMetric, TaskFilter, WorkspaceStore, WorkspaceView } from './store.js';
import { workspaceTools } from './tools.js';

interface PendingActionRecord {
  readonly actionId: string;
  readonly kind: 'archive' | 'reset';
  readonly tier: 'confirm' | 'explicit';
  readonly confirmationPhrase?: string;
}

const SURFACE_ID = 'playground-surface';

function extractPathname(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    if (input.startsWith('http://') || input.startsWith('https://')) {
      return new URL(input).pathname;
    }
    return input.split('?')[0] ?? input;
  }
  if (input instanceof URL) {
    return input.pathname;
  }
  return new URL(input.url, 'http://localhost').pathname;
}

function createSSEResponse(events: readonly SidekickEvent[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
}

function createJsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

async function parseJsonBody(input: RequestInfo | URL, init?: RequestInit): Promise<unknown> {
  if (init?.body !== undefined && init.body !== null) {
    if (typeof init.body === 'string') {
      return JSON.parse(init.body) as unknown;
    }
  }
  if (typeof Request !== 'undefined' && input instanceof Request) {
    return input.json() as Promise<unknown>;
  }
  return {};
}

function parseFilterIntent(normalized: string): TaskFilter | null {
  if (normalized === 'show all' || /\bfilter\s+all\b/.test(normalized)) {
    return 'all';
  }
  if (/\bfilter\s+done\b/.test(normalized)) {
    return 'done';
  }
  if (/\bfilter\s+todo\b/.test(normalized)) {
    return 'todo';
  }
  if (/\bfilter\s+(?:in_progress|in\s+progress)\b/.test(normalized)) {
    return 'in_progress';
  }
  return null;
}

function parseNavigationIntent(normalized: string): WorkspaceView | null {
  if (/\banalytics\b/.test(normalized)) {
    return 'analytics';
  }
  if (/\bboard\b/.test(normalized)) {
    return 'board';
  }
  return null;
}

function parseInspectIntent(normalized: string): AnalyticsMetric | null {
  const match = /\b(?:inspect|focus)\s+(total|todo|done|in_progress|in\s+progress)\b/.exec(
    normalized,
  );
  if (match === null) {
    return null;
  }
  const raw = match[1].replace(/\s+/, '_');
  if (raw === 'total' || raw === 'todo' || raw === 'in_progress' || raw === 'done') {
    return raw;
  }
  return null;
}

/**
 * Creates a deterministic in-browser `fetch` implementation simulating a Sidekick SSE backend
 * (`/stream`, `/action`, `/tool-result`) backed by `workspaceTools` and `store`.
 */
export function createMockSidekickFetch(store: WorkspaceStore): typeof globalThis.fetch {
  const pendingActions = new Map<string, PendingActionRecord>();
  const pendingToolResults = new Map<
    string,
    {
      resolve: (payload: SidekickToolResultRequest) => void;
      reject: (error: Error) => void;
    }
  >();
  let sequence = 0;

  function nextId(prefix: string): string {
    sequence += 1;
    return `${prefix}-${sequence}`;
  }

  function waitForToolResult(
    turnId: string,
    callId: string,
    signal?: AbortSignal | null,
  ): Promise<SidekickToolResultRequest> {
    const key = `${turnId}:${callId}`;
    return new Promise<SidekickToolResultRequest>((resolve, reject) => {
      const cleanup = (): void => {
        pendingToolResults.delete(key);
        signal?.removeEventListener('abort', onAbort);
      };
      const onAbort = (): void => {
        cleanup();
        reject(new Error('Stream aborted while awaiting tool result.'));
      };
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
      pendingToolResults.set(key, {
        resolve: (payload) => {
          cleanup();
          resolve(payload);
        },
        reject: (err) => {
          cleanup();
          reject(err);
        },
      });
    });
  }

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (
      init?.method ??
      (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
    ).toUpperCase();
    const pathname = extractPathname(input);

    if (method !== 'POST') {
      return createJsonResponse({ error: `Method ${method} not allowed.` }, 405);
    }

    let rawBody: unknown;
    try {
      rawBody = await parseJsonBody(input, init);
    } catch {
      return createJsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    if (pathname.endsWith('/stream')) {
      const parsedReq = SidekickStreamRequestSchema.safeParse(rawBody);
      if (!parsedReq.success) {
        return createJsonResponse(
          { error: 'Invalid stream request payload.', issues: parsedReq.error.issues },
          400,
        );
      }

      const req = parsedReq.data;
      const activeDefs = workspaceTools.selectActive(req.activeTools);
      const activeSchemas = workspaceTools.toJSONSchemas(req.activeTools);
      const activeNames = new Set(activeDefs.map((tool) => tool.name));
      const trimmedInput = req.input.trim();
      const normalized = trimmedInput.toLowerCase();

      const events: SidekickEvent[] = [
        {
          type: 'turn_start',
          turnId: req.turnId,
          ...(req.sessionId !== undefined ? { sessionId: req.sessionId } : {}),
          mode: req.mode,
        },
      ];

      const addTaskMatch = /^add\s+task\s+(.+)$/i.exec(trimmedInput);
      const filterIntent = parseFilterIntent(normalized);
      const navIntent = parseNavigationIntent(normalized);
      const inspectIntent = parseInspectIntent(normalized);

      if (inspectIntent !== null) {
        if (activeNames.has('highlightMetric')) {
          events.push({
            type: 'client_tool',
            turnId: req.turnId,
            callId: nextId('call-highlight'),
            toolName: 'highlightMetric',
            args: { metric: inspectIntent },
          });
          events.push({
            type: 'spoken',
            turnId: req.turnId,
            delta: `Highlighted "${inspectIntent}" on Analytics.`,
            final: true,
          });
          events.push({
            type: 'turn_end',
            turnId: req.turnId,
            finishReason: 'stop',
          });
          return createSSEResponse(events);
        }

        if (activeNames.has('navigateToView')) {
          const navCallId = nextId('call-nav');
          const encoder = new TextEncoder();
          const enqueueEvent = (
            controller: ReadableStreamDefaultController<Uint8Array>,
            event: SidekickEvent,
          ): void => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          };

          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              for (const event of events) {
                enqueueEvent(controller, event);
              }
              enqueueEvent(controller, {
                type: 'client_tool',
                turnId: req.turnId,
                callId: navCallId,
                toolName: 'navigateToView',
                args: { view: 'analytics' },
                expectResult: true,
              });

              void waitForToolResult(req.turnId, navCallId, init?.signal)
                .then((toolResult) => {
                  const updatedDefs = workspaceTools.selectActive(toolResult.activeTools ?? []);
                  const updatedNames = new Set(updatedDefs.map((tool) => tool.name));
                  if (updatedNames.has('highlightMetric')) {
                    enqueueEvent(controller, {
                      type: 'client_tool',
                      turnId: req.turnId,
                      callId: nextId('call-highlight'),
                      toolName: 'highlightMetric',
                      args: { metric: inspectIntent },
                    });
                    enqueueEvent(controller, {
                      type: 'spoken',
                      turnId: req.turnId,
                      delta: `Switched to Analytics and highlighted "${inspectIntent}" in one turn.`,
                      final: true,
                    });
                  } else {
                    enqueueEvent(controller, {
                      type: 'spoken',
                      turnId: req.turnId,
                      delta: 'Switched to Analytics, but highlightMetric was not mounted.',
                      final: true,
                    });
                  }
                  enqueueEvent(controller, {
                    type: 'turn_end',
                    turnId: req.turnId,
                    finishReason: 'stop',
                  });
                  controller.close();
                })
                .catch(() => {
                  try {
                    controller.close();
                  } catch {
                    // Stream already closed or cancelled.
                  }
                });
            },
            cancel() {
              const waiter = pendingToolResults.get(`${req.turnId}:${navCallId}`);
              waiter?.reject(new Error('Stream cancelled.'));
            },
          });

          return new Response(stream, {
            status: 200,
            headers: {
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache',
            },
          });
        }

        events.push({
          type: 'spoken',
          turnId: req.turnId,
          delta: 'Neither highlightMetric nor navigateToView is active.',
          final: true,
        });
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'stop',
        });
        return createSSEResponse(events);
      }

      if (addTaskMatch !== null) {
        const title = addTaskMatch[1].trim();
        if (activeNames.has('createTask')) {
          events.push({
            type: 'client_tool',
            turnId: req.turnId,
            callId: nextId('call-create'),
            toolName: 'createTask',
            args: { title },
          });
          events.push({
            type: 'invalidate',
            turnId: req.turnId,
            keys: ['tasks:list'],
          });
          events.push({
            type: 'spoken',
            turnId: req.turnId,
            delta: `Created task "${title}".`,
            final: true,
          });
        } else {
          events.push({
            type: 'spoken',
            turnId: req.turnId,
            delta:
              'Cannot create a task here because createTask is only available on the Task Board.',
            final: true,
          });
        }
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'stop',
        });
        return createSSEResponse(events);
      }

      if (/\barchive\b/.test(normalized)) {
        const actionId = nextId('action-archive');
        const completedCount = store.tasks.value.filter((task) => task.status === 'done').length;

        pendingActions.set(actionId, {
          actionId,
          kind: 'archive',
          tier: 'confirm',
        });

        events.push({
          type: 'action_required',
          turnId: req.turnId,
          actionId,
          tier: 'confirm',
          title: 'Archive completed tasks',
          summary: `Archive ${completedCount} completed task(s) from the workspace.`,
          details: { completedCount },
          expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        });
        events.push({
          type: 'spoken',
          turnId: req.turnId,
          delta: `Please confirm archiving ${completedCount} completed task(s).`,
          final: true,
        });
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'action_pending',
        });
        return createSSEResponse(events);
      }

      if (/\breset\b/.test(normalized)) {
        const actionId = nextId('action-reset');
        pendingActions.set(actionId, {
          actionId,
          kind: 'reset',
          tier: 'explicit',
          confirmationPhrase: 'RESET',
        });

        events.push({
          type: 'action_required',
          turnId: req.turnId,
          actionId,
          tier: 'explicit',
          title: 'Reset workspace',
          summary: 'Restore the workspace tasks, filter, and active view to default.',
          confirmationPhrase: 'RESET',
          expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        });
        events.push({
          type: 'spoken',
          turnId: req.turnId,
          delta: 'Type RESET to confirm restoring the workspace.',
          final: true,
        });
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'action_pending',
        });
        return createSSEResponse(events);
      }

      if (filterIntent !== null) {
        const matchingCount =
          filterIntent === 'all'
            ? store.tasks.value.length
            : store.tasks.value.filter((task) => task.status === filterIntent).length;
        const canFilter = activeNames.has('filterTasks');

        if (canFilter) {
          events.push({
            type: 'client_tool',
            turnId: req.turnId,
            callId: nextId('call-filter'),
            toolName: 'filterTasks',
            args: { status: filterIntent },
          });
        }

        events.push({
          type: 'a2ui',
          turnId: req.turnId,
          message: {
            version: '1.0',
            updateComponents: {
              surfaceId: SURFACE_ID,
              components: [
                {
                  id: 'root',
                  component: 'StackLayout',
                  direction: 'column',
                  children: ['filter-metric', 'filter-banner'],
                },
                {
                  id: 'filter-metric',
                  component: 'MetricCard',
                  label: 'Visible Tasks',
                  value: { '@path': '/stats/visible' },
                  detail: `Filter: ${filterIntent}`,
                },
                {
                  id: 'filter-banner',
                  component: 'InfoBanner',
                  title: canFilter ? 'Task Filter Applied' : 'Filter Unavailable',
                  message: canFilter
                    ? `Filtered task board to "${filterIntent}" (${matchingCount} visible).`
                    : 'Switch back to the Task Board view to filter tasks.',
                  tone: canFilter ? 'success' : 'warning',
                },
              ],
            },
          },
        });
        events.push({
          type: 'a2ui',
          turnId: req.turnId,
          message: {
            version: '1.0',
            updateDataModel: {
              surfaceId: SURFACE_ID,
              path: '/stats/visible',
              value: matchingCount,
            },
          },
        });
        events.push({
          type: 'spoken',
          turnId: req.turnId,
          delta: canFilter
            ? `Filtered tasks to "${filterIntent}" (${matchingCount} visible).`
            : 'filterTasks is not active on the current view.',
          final: true,
        });
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'stop',
        });
        return createSSEResponse(events);
      }

      if (navIntent !== null) {
        if (activeNames.has('navigateToView')) {
          events.push({
            type: 'client_tool',
            turnId: req.turnId,
            callId: nextId('call-nav'),
            toolName: 'navigateToView',
            args: { view: navIntent },
          });
          events.push({
            type: 'spoken',
            turnId: req.turnId,
            delta: `Switched view to ${navIntent}.`,
            final: true,
          });
        } else {
          events.push({
            type: 'spoken',
            turnId: req.turnId,
            delta: 'Navigation tool is not active.',
            final: true,
          });
        }
        events.push({
          type: 'turn_end',
          turnId: req.turnId,
          finishReason: 'stop',
        });
        return createSSEResponse(events);
      }

      const activeToolSummary =
        activeSchemas.length > 0
          ? activeSchemas.map((schema) => `${schema.name} (${schema.tier})`).join(', ')
          : 'none';
      const defaultMessage = `Active tools (${activeSchemas.length}): ${activeToolSummary}. Try "filter done", "analytics", "add task Write docs", "archive", or "reset".`;

      events.push({
        type: 'a2ui',
        turnId: req.turnId,
        message: {
          version: '1.0',
          updateComponents: {
            surfaceId: SURFACE_ID,
            components: [
              {
                id: 'root',
                component: 'InfoBanner',
                title: 'Workspace Assistant',
                message: defaultMessage,
                tone: 'info',
              },
            ],
          },
        },
      });
      events.push({
        type: 'spoken',
        turnId: req.turnId,
        delta: defaultMessage,
        final: true,
      });
      events.push({
        type: 'turn_end',
        turnId: req.turnId,
        finishReason: 'stop',
      });
      return createSSEResponse(events);
    }

    if (pathname.endsWith('/action')) {
      const parsedAction = SidekickActionRequestSchema.safeParse(rawBody);
      if (!parsedAction.success) {
        return createJsonResponse(
          { error: 'Invalid action request payload.', issues: parsedAction.error.issues },
          400,
        );
      }

      const req = parsedAction.data;
      const pending = pendingActions.get(req.actionId);
      if (pending === undefined) {
        const missingResponse: SidekickActionResponse = {
          actionId: req.actionId,
          status: 'failed',
          message: `Unknown or expired action "${req.actionId}".`,
        };
        return createJsonResponse(missingResponse, 404);
      }

      if (!req.confirmed) {
        pendingActions.delete(req.actionId);
        const rejectedResponse: SidekickActionResponse = {
          actionId: req.actionId,
          status: 'rejected',
          message: 'Action rejected by user.',
        };
        return createJsonResponse(rejectedResponse);
      }

      if (pending.tier === 'explicit' && req.confirmationInput !== 'RESET') {
        const failedResponse: SidekickActionResponse = {
          actionId: req.actionId,
          status: 'failed',
          message: 'Confirmation phrase "RESET" is required.',
        };
        return createJsonResponse(failedResponse);
      }

      pendingActions.delete(req.actionId);

      if (pending.kind === 'archive') {
        const archivedCount = store.archiveCompleted();
        const completedResponse: SidekickActionResponse = {
          actionId: req.actionId,
          status: 'completed',
          message: `Archived ${archivedCount} completed task(s).`,
          result: { archivedCount },
          invalidate: ['tasks:list'],
        };
        return createJsonResponse(completedResponse);
      }

      store.resetWorkspace();
      const resetResponse: SidekickActionResponse = {
        actionId: req.actionId,
        status: 'completed',
        message: 'Workspace reset to default tasks and view.',
        result: { reset: true },
        invalidate: ['tasks:list'],
      };
      return createJsonResponse(resetResponse);
    }

    if (pathname.endsWith('/tool-result')) {
      const parsedToolResult = SidekickToolResultRequestSchema.safeParse(rawBody);
      if (!parsedToolResult.success) {
        return createJsonResponse({ ok: false, error: 'Invalid tool result payload.' }, 400);
      }
      const key = `${parsedToolResult.data.turnId}:${parsedToolResult.data.callId}`;
      pendingToolResults.get(key)?.resolve(parsedToolResult.data);
      return createJsonResponse({ ok: true });
    }

    return createJsonResponse({ error: `Unknown endpoint "${pathname}".` }, 404);
  };
}
