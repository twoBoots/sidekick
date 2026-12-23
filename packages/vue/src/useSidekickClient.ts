import {
  parseSSEStream,
  SidekickActionResponseSchema,
  type SidekickActionRequest,
  type SidekickActionRequiredTier,
  type SidekickActionResponse,
  type SidekickActionStatus,
  type SidekickErrorEvent,
  type SidekickEvent,
  type SidekickFinishReason,
  type SidekickMode,
  type SidekickStreamRequest,
  type SidekickToolResultRequest,
} from '@twoboots/sidekick-core';
import {
  getCurrentScope,
  nextTick,
  onScopeDispose,
  ref,
  shallowRef,
  type Ref,
  type ShallowRef,
} from 'vue';
import { useSidekick, type SidekickInstance } from './registry.js';
import { applyA2UIMessageToSurfaces, type A2UISurfaceState } from './surface.js';

/**
 * Stable error codes raised directly by `useSidekickClient`.
 */
export type SidekickClientErrorCode =
  | 'fetch_unavailable'
  | 'stream_http_error'
  | 'tool_result_http_error'
  | 'action_http_error'
  | 'continuation_interrupted';

/**
 * Structured error raised directly by `useSidekickClient` with a stable `code`
 * (and optional HTTP `status`), so hosts never need to match on `error.message`.
 */
export class SidekickClientError extends Error {
  readonly code: SidekickClientErrorCode;
  readonly status?: number;

  constructor(
    code: SidekickClientErrorCode,
    message: string,
    options?: { readonly status?: number; readonly cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'SidekickClientError';
    this.code = code;
    if (options?.status !== undefined) {
      this.status = options.status;
    }
  }
}

/**
 * Type guard checking whether an unknown error value is a `SidekickClientError`.
 */
export function isSidekickClientError(value: unknown): value is SidekickClientError {
  return value instanceof SidekickClientError;
}

/**
 * Execution state of the Sidekick streaming client.
 */
export type SidekickClientStatus = 'idle' | 'streaming' | 'error';

/**
 * Recorded interaction turn tracked by `useSidekickClient`.
 */
export interface SidekickTurn {
  readonly turnId: string;
  readonly mode: SidekickMode;
  readonly input: string;
  readonly text: string;
  readonly blocks: readonly string[];
  readonly final: boolean;
  readonly finishReason?: SidekickFinishReason;
  readonly error?: SidekickErrorEvent | Error;
}

/**
 * Lifecycle status of a pending `action_required` approval card.
 */
export type SidekickPendingActionStatus = 'pending' | 'executing' | SidekickActionStatus;

/**
 * Pending or resolved user confirmation action tracked by `useSidekickClient`.
 */
export interface SidekickPendingAction {
  readonly actionId: string;
  readonly turnId: string;
  readonly tier: SidekickActionRequiredTier;
  readonly title: string;
  readonly summary: string;
  readonly details?: Record<string, unknown>;
  readonly confirmationPhrase?: string;
  readonly expiresAt: string;
  readonly status: SidekickPendingActionStatus;
  readonly message?: string;
  readonly result?: unknown;
}

/**
 * Decision payload accepted by `executeAction`.
 */
export type SidekickActionDecision =
  | boolean
  | {
      readonly confirmed: boolean;
      readonly confirmationInput?: string;
      readonly sessionId?: string;
    };

/**
 * Per-turn overrides accepted by `sendCommand` and `sendMessage`.
 */
export interface SidekickSendOverrides {
  readonly turnId?: string;
  readonly sessionId?: string;
  readonly activeTools?: readonly string[];
  readonly context?: Record<string, unknown>;
}

/**
 * Configuration options for `useSidekickClient`.
 */
export interface UseSidekickClientOptions {
  readonly streamEndpoint?: string;
  readonly actionEndpoint?: string;
  readonly toolResultEndpoint?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly onInvalidate?: (keys: string[]) => void;
  readonly onToolResult?: (payload: SidekickToolResultRequest) => Promise<void> | void;
  readonly headers?: Record<string, string> | (() => Record<string, string>);
  readonly sidekick?: SidekickInstance;
}

/**
 * Reactive client interface returned by `useSidekickClient`.
 */
export interface SidekickClient {
  readonly status: Ref<SidekickClientStatus>;
  readonly sessionId: Ref<string | undefined>;
  readonly turns: ShallowRef<readonly SidekickTurn[]>;
  readonly lastCommand: ShallowRef<SidekickTurn | null>;
  readonly surfaces: ShallowRef<ReadonlyMap<string, A2UISurfaceState>>;
  readonly pendingActions: ShallowRef<readonly SidekickPendingAction[]>;
  readonly lastError: ShallowRef<Error | SidekickErrorEvent | null>;
  sendCommand(input: string, overrides?: SidekickSendOverrides): Promise<void>;
  sendMessage(input: string, overrides?: SidekickSendOverrides): Promise<void>;
  cancel(): void;
  executeAction(
    actionId: string,
    decision: SidekickActionDecision,
  ): Promise<SidekickActionResponse>;
  clearConversation(): void;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sidekick-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveHeaders(
  headersOption?: Record<string, string> | (() => Record<string, string>),
): Record<string, string> {
  if (headersOption === undefined) {
    return {};
  }
  return typeof headersOption === 'function' ? headersOption() : headersOption;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

function appendSpokenDelta(turn: SidekickTurn, delta: string, final: boolean): SidekickTurn {
  if (delta.length === 0 && (turn.blocks.length === 0 || turn.final)) {
    return {
      ...turn,
      final,
    };
  }

  const nextBlocks =
    turn.blocks.length === 0 || turn.final
      ? [...turn.blocks, delta]
      : [...turn.blocks.slice(0, -1), `${turn.blocks[turn.blocks.length - 1]}${delta}`];

  return {
    ...turn,
    blocks: nextBlocks,
    text: nextBlocks.join('\n\n'),
    final,
  };
}

/**
 * Unified SSE streaming client composable for both ephemeral `command` turns and persistent
 * `conversation` threads, supporting automatic tool dispatch, A2UI v1.0 surface patching,
 * cache invalidation hooks, and deterministic `POST /action` approvals.
 */
export function useSidekickClient(options?: UseSidekickClientOptions): SidekickClient {
  const sidekick = options?.sidekick ?? useSidekick();
  const streamEndpoint = options?.streamEndpoint ?? '/stream';
  const actionEndpoint = options?.actionEndpoint ?? '/action';
  const toolResultEndpoint = options?.toolResultEndpoint ?? '/tool-result';

  const status = ref<SidekickClientStatus>('idle');
  const sessionId = ref<string | undefined>(undefined);
  const turns = shallowRef<readonly SidekickTurn[]>([]);
  const lastCommand = shallowRef<SidekickTurn | null>(null);
  const surfaces = shallowRef<ReadonlyMap<string, A2UISurfaceState>>(new Map());
  const pendingActions = shallowRef<readonly SidekickPendingAction[]>([]);
  const lastError = shallowRef<Error | SidekickErrorEvent | null>(null);

  let activeController: AbortController | null = null;

  function resolveFetch(): typeof globalThis.fetch {
    const fetchFn = options?.fetch ?? globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new SidekickClientError(
        'fetch_unavailable',
        'Fetch API is unavailable in this environment.',
      );
    }
    return fetchFn;
  }

  function updateTurn(turnId: string, updater: (turn: SidekickTurn) => SidekickTurn): void {
    if (lastCommand.value?.turnId === turnId) {
      lastCommand.value = updater(lastCommand.value);
      return;
    }

    let found = false;
    const next = turns.value.map((turn) => {
      if (turn.turnId !== turnId) {
        return turn;
      }
      found = true;
      return updater(turn);
    });
    if (found) {
      turns.value = next;
    }
  }

  function updatePendingAction(
    actionId: string,
    updater: (action: SidekickPendingAction) => SidekickPendingAction,
  ): void {
    let found = false;
    const next = pendingActions.value.map((action) => {
      if (action.actionId !== actionId) {
        return action;
      }
      found = true;
      return updater(action);
    });
    if (found) {
      pendingActions.value = next;
    }
  }

  interface StreamReadState {
    sawContinuation: boolean;
    sawTerminalEvent: boolean;
  }

  async function consumeSSEStream(
    body: ReadableStream<Uint8Array>,
    turnId: string,
    turnSessionId: string | undefined,
    signal: AbortSignal,
    isContinuation = false,
  ): Promise<void> {
    const streamState: StreamReadState = {
      sawContinuation: false,
      sawTerminalEvent: false,
    };

    for await (const frame of parseSSEStream(body)) {
      if (signal.aborted) {
        break;
      }
      if (!frame.ok) {
        lastError.value = frame.error;
        status.value = 'error';
        continue;
      }
      await handleEvent(frame.event, turnId, turnSessionId, signal, streamState);
    }

    if (
      isContinuation &&
      !signal.aborted &&
      !streamState.sawTerminalEvent &&
      !streamState.sawContinuation
    ) {
      const interruptedError = new SidekickClientError(
        'continuation_interrupted',
        'Continuation stream closed before turn_end.',
      );
      lastError.value = interruptedError;
      status.value = 'error';
      updateTurn(turnId, (turn) => ({
        ...turn,
        error: interruptedError,
        final: true,
      }));
    }
  }

  async function dispatchToolResult(
    payload: SidekickToolResultRequest,
    turnId: string,
    turnSessionId: string | undefined,
    signal: AbortSignal,
  ): Promise<boolean> {
    if (options?.onToolResult !== undefined) {
      await options.onToolResult(payload);
      return false;
    }

    const fetchFn = resolveFetch();
    const response = await fetchFn(toolResultEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        ...resolveHeaders(options?.headers),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      throw new SidekickClientError(
        'tool_result_http_error',
        `Tool result request failed with status ${response.status}.`,
        { status: response.status },
      );
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().includes('text/event-stream') && response.body !== null) {
      await consumeSSEStream(response.body, turnId, turnSessionId, signal, true);
      return true;
    }

    return false;
  }

  async function handleEvent(
    event: SidekickEvent,
    fallbackTurnId: string,
    turnSessionId: string | undefined,
    signal: AbortSignal,
    streamState: StreamReadState,
  ): Promise<void> {
    switch (event.type) {
      case 'turn_start': {
        if (event.mode === 'conversation' && event.sessionId !== undefined) {
          sessionId.value = event.sessionId;
        }
        break;
      }
      case 'spoken': {
        updateTurn(event.turnId, (turn) => appendSpokenDelta(turn, event.delta, event.final));
        break;
      }
      case 'a2ui': {
        surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, event.message, event.turnId);
        break;
      }
      case 'client_tool': {
        const invokeResult = await sidekick.invokeTool(event.toolName, event.args, { signal });
        if (event.expectResult === true) {
          await nextTick();
          if (signal.aborted) {
            break;
          }
          const effectiveSessionId = sessionId.value ?? turnSessionId;
          const payload: SidekickToolResultRequest = {
            turnId: event.turnId,
            callId: event.callId,
            ...(effectiveSessionId !== undefined ? { sessionId: effectiveSessionId } : {}),
            ...(invokeResult.ok
              ? { result: invokeResult.result }
              : { error: invokeResult.error.message }),
            activeTools: [...sidekick.activeToolNames.value],
          };
          const continued = await dispatchToolResult(
            payload,
            fallbackTurnId,
            effectiveSessionId,
            signal,
          );
          if (continued) {
            streamState.sawContinuation = true;
          }
        }
        break;
      }
      case 'invalidate': {
        options?.onInvalidate?.(event.keys);
        break;
      }
      case 'action_required': {
        const nextAction: SidekickPendingAction = {
          actionId: event.actionId,
          turnId: event.turnId,
          tier: event.tier,
          title: event.title,
          summary: event.summary,
          ...(event.details !== undefined ? { details: event.details } : {}),
          ...(event.confirmationPhrase !== undefined
            ? { confirmationPhrase: event.confirmationPhrase }
            : {}),
          expiresAt: event.expiresAt,
          status: 'pending',
        };
        const existingIndex = pendingActions.value.findIndex(
          (item) => item.actionId === event.actionId,
        );
        if (existingIndex === -1) {
          pendingActions.value = [...pendingActions.value, nextAction];
        } else {
          pendingActions.value = pendingActions.value.map((item, index) =>
            index === existingIndex ? nextAction : item,
          );
        }
        break;
      }
      case 'turn_end': {
        if (event.finishReason === 'action_pending' && streamState.sawContinuation) {
          break;
        }
        streamState.sawTerminalEvent = true;
        updateTurn(event.turnId, (turn) => ({
          ...turn,
          finishReason: event.finishReason,
          final: true,
        }));
        if (status.value !== 'error') {
          status.value = 'idle';
        }
        break;
      }
      case 'error': {
        streamState.sawTerminalEvent = true;
        lastError.value = event;
        status.value = 'error';
        updateTurn(event.turnId ?? fallbackTurnId, (turn) => ({
          ...turn,
          error: event,
          final: true,
        }));
        break;
      }
    }
  }

  async function runTurn(
    mode: SidekickMode,
    input: string,
    overrides?: SidekickSendOverrides,
  ): Promise<void> {
    cancel();

    const turnId = overrides?.turnId ?? generateId();
    let turnSessionId = overrides?.sessionId;
    if (mode === 'conversation') {
      if (turnSessionId !== undefined) {
        sessionId.value = turnSessionId;
      } else if (sessionId.value === undefined) {
        sessionId.value = generateId();
      }
      turnSessionId = sessionId.value;
    }

    const controller = new AbortController();
    activeController = controller;

    const initialTurn: SidekickTurn = {
      turnId,
      mode,
      input,
      text: '',
      blocks: [],
      final: false,
    };

    if (mode === 'command') {
      lastCommand.value = initialTurn;
    } else {
      turns.value = [...turns.value, initialTurn];
    }
    status.value = 'streaming';
    lastError.value = null;

    const requestBody: SidekickStreamRequest = {
      mode,
      ...(turnSessionId !== undefined ? { sessionId: turnSessionId } : {}),
      turnId,
      input,
      activeTools: [...(overrides?.activeTools ?? sidekick.activeToolNames.value)],
      context: {
        ...sidekick.getContextSnapshot(),
        ...overrides?.context,
      },
    };

    try {
      const fetchFn = resolveFetch();
      const response = await fetchFn(streamEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...resolveHeaders(options?.headers),
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      if (!response.ok || response.body === null) {
        throw new SidekickClientError(
          'stream_http_error',
          `Stream request failed with status ${response.status}.`,
          { status: response.status },
        );
      }

      await consumeSSEStream(response.body, turnId, turnSessionId, controller.signal);

      if (controller.signal.aborted) {
        updateTurn(turnId, (turn) => ({
          ...turn,
          finishReason: 'cancelled',
          final: true,
        }));
        if (activeController === controller) {
          activeController = null;
          status.value = 'idle';
        }
        return;
      }

      if (activeController === controller) {
        activeController = null;
        if (status.value === 'streaming') {
          status.value = 'idle';
        }
      }
    } catch (error) {
      if (isAbortError(error, controller.signal)) {
        updateTurn(turnId, (turn) => ({
          ...turn,
          finishReason: 'cancelled',
          final: true,
        }));
        if (activeController === controller) {
          activeController = null;
          status.value = 'idle';
        }
        return;
      }

      const err = toError(error);
      if (!controller.signal.aborted) {
        controller.abort(err);
      }
      lastError.value = err;
      status.value = 'error';
      updateTurn(turnId, (turn) => ({
        ...turn,
        error: err,
        final: true,
      }));
      if (activeController === controller) {
        activeController = null;
      }
    }
  }

  function sendCommand(input: string, overrides?: SidekickSendOverrides): Promise<void> {
    return runTurn('command', input, overrides);
  }

  function sendMessage(input: string, overrides?: SidekickSendOverrides): Promise<void> {
    return runTurn('conversation', input, overrides);
  }

  function cancel(): void {
    if (activeController !== null) {
      activeController.abort();
      activeController = null;
    }
    if (status.value === 'streaming') {
      status.value = 'idle';
    }
  }

  async function executeAction(
    actionId: string,
    decision: SidekickActionDecision,
  ): Promise<SidekickActionResponse> {
    updatePendingAction(actionId, (action) => ({
      ...action,
      status: 'executing',
    }));

    const confirmed = typeof decision === 'boolean' ? decision : decision.confirmed;
    const confirmationInput =
      typeof decision === 'boolean' ? undefined : decision.confirmationInput;
    const reqSessionId =
      (typeof decision === 'boolean' ? undefined : decision.sessionId) ?? sessionId.value;

    const requestBody: SidekickActionRequest = {
      actionId,
      confirmed,
      ...(confirmationInput !== undefined ? { confirmationInput } : {}),
      ...(reqSessionId !== undefined ? { sessionId: reqSessionId } : {}),
    };

    try {
      const fetchFn = resolveFetch();
      const response = await fetchFn(actionEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...resolveHeaders(options?.headers),
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new SidekickClientError(
          'action_http_error',
          `Action request failed with status ${response.status}.`,
          { status: response.status },
        );
      }

      const rawJson: unknown = await response.json();
      const parsed = SidekickActionResponseSchema.parse(rawJson);

      updatePendingAction(actionId, (action) => ({
        ...action,
        status: parsed.status,
        ...(parsed.message !== undefined ? { message: parsed.message } : {}),
        ...(parsed.result !== undefined ? { result: parsed.result } : {}),
      }));

      if (parsed.invalidate !== undefined && parsed.invalidate.length > 0) {
        options?.onInvalidate?.(parsed.invalidate);
      }

      return parsed;
    } catch (error) {
      const err = toError(error);
      lastError.value = err;
      updatePendingAction(actionId, (action) => ({
        ...action,
        status: 'failed',
        message: err.message,
      }));
      throw err;
    }
  }

  function clearConversation(): void {
    cancel();
    sessionId.value = undefined;
    turns.value = [];
    lastCommand.value = null;
    surfaces.value = new Map();
    pendingActions.value = [];
    lastError.value = null;
    status.value = 'idle';
  }

  if (getCurrentScope() !== undefined) {
    onScopeDispose(cancel);
  }

  return {
    status,
    sessionId,
    turns,
    lastCommand,
    surfaces,
    pendingActions,
    lastError,
    sendCommand,
    sendMessage,
    cancel,
    executeAction,
    clearConversation,
  };
}
