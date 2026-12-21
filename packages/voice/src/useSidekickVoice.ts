import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type Ref,
  type ShallowRef,
} from 'vue';
import {
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  isBrowserAudioSupported,
} from './audio.js';
import {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  createForceEndTurnMessage,
  parseFluxMessage,
} from './flux.js';
import { createDeepgramFluxTts } from './tts.js';
import type {
  DeepgramFluxServerMessage,
  DeepgramFluxTtsController,
  DeepgramFluxTtsOptions,
  DeepgramFluxTtsPushOptions,
  SidekickVoiceAudioCapture,
  SidekickVoiceAudioPlayback,
  SidekickVoiceController,
  SidekickVoiceMode,
  SidekickVoiceState,
  SidekickVoiceWebSocket,
  SidekickVoiceWebSocketFactory,
  UseSidekickVoiceOptions,
} from './types.js';

const WS_READY_STATE_OPEN = 1;

interface SpeculativeTurn {
  readonly turnIndex: number | undefined;
  readonly transcript: string;
  readonly controller: AbortController;
  readonly promise: Promise<void>;
}

function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }
  return new Error(typeof error === 'string' ? error : 'Unknown voice error.');
}

function isTtsController(
  value: DeepgramFluxTtsOptions | DeepgramFluxTtsController,
): value is DeepgramFluxTtsController {
  return (
    'pushDelta' in value &&
    typeof value.pushDelta === 'function' &&
    'cancel' in value &&
    typeof value.cancel === 'function'
  );
}

function defaultWebSocketFactory(url: string, protocols: string[]): SidekickVoiceWebSocket {
  if (typeof WebSocket === 'undefined') {
    throw new Error('WebSocket is not supported in this environment.');
  }
  return new WebSocket(url, protocols) as unknown as SidekickVoiceWebSocket;
}

function waitForSocketOpen(socket: SidekickVoiceWebSocket, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new Error('Voice connection cancelled.'));
  }
  if (socket.readyState === WS_READY_STATE_OPEN) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      socket.onopen = null;
      socket.onerror = null;
      socket.onclose = null;
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error('Voice connection cancelled.'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    socket.onopen = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (signal.aborted) {
        reject(new Error('Voice connection cancelled.'));
        return;
      }
      resolve();
    };

    socket.onerror = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error('Deepgram Flux WebSocket failed to connect.'));
    };

    socket.onclose = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error('Deepgram Flux WebSocket closed before opening.'));
    };
  });
}

/**
 * Vue 3.5+ composable managing Deepgram Flux STT/TTS lifecycle in Push-to-Talk (`ptt`) or
 * Hands-Free Live (`live`) mode with ephemeral JWT authentication, `EagerEOT` speculative
 * cancellation, and native Web Audio barge-in.
 */
export function useSidekickVoice(options: UseSidekickVoiceOptions): SidekickVoiceController {
  const state: Ref<SidekickVoiceState> = ref('idle');
  const getState = (): SidekickVoiceState => state.value;
  const mode: Ref<SidekickVoiceMode | null> = ref(null);
  const interimTranscript = ref('');
  const finalTranscript = ref('');
  const conversationHistory: ShallowRef<readonly string[]> = shallowRef([]);
  const lastError: ShallowRef<Error | null> = shallowRef(null);

  const isSupported = computed(() => {
    const hasWs = options.wsFactory !== undefined || typeof WebSocket !== 'undefined';
    const hasAudio = options.audioCapture !== undefined || isBrowserAudioSupported();
    return hasWs && hasAudio;
  });

  const wsFactory: SidekickVoiceWebSocketFactory = options.wsFactory ?? defaultWebSocketFactory;
  const capture: SidekickVoiceAudioCapture =
    options.audioCapture ?? createBrowserAudioCapture({ sampleRate: options.sampleRate });

  let internalPlayback: SidekickVoiceAudioPlayback | null = null;
  let internalPlaybackClosed = false;

  function resolvePlayback(): SidekickVoiceAudioPlayback {
    if (options.audioPlayback !== undefined) {
      return options.audioPlayback;
    }
    if (internalPlayback === null || internalPlaybackClosed) {
      internalPlayback = createBrowserAudioPlayback({ sampleRate: options.sampleRate });
      internalPlaybackClosed = false;
    }
    return internalPlayback;
  }

  let ws: SidekickVoiceWebSocket | null = null;
  let expectedClose = false;
  let sessionToken = 0;
  let speculativeTurn: SpeculativeTurn | null = null;
  let activeConnectController: AbortController | null = null;
  let activeTurnController: AbortController | null = null;
  let activeSpeakController: AbortController | null = null;

  const externalTts: DeepgramFluxTtsController | null =
    options.tts !== undefined && isTtsController(options.tts) ? options.tts : null;
  const configuredTtsOptions: DeepgramFluxTtsOptions | undefined =
    options.tts !== undefined && !isTtsController(options.tts) ? options.tts : undefined;
  let ownedTts: DeepgramFluxTtsController | null = null;
  let selectedTtsModel: string | undefined = configuredTtsOptions?.model;

  const sharedPlaybackProxy: SidekickVoiceAudioPlayback = {
    enqueue(chunk) {
      return resolvePlayback().enqueue(chunk);
    },
    flush() {
      const activePlayback = options.audioPlayback ?? internalPlayback;
      activePlayback?.flush();
    },
    close() {
      return Promise.resolve();
    },
  };

  function syncSpeakingState(speaking: boolean): void {
    if (speaking) {
      if (state.value !== 'error') {
        state.value = 'speaking';
      }
      return;
    }
    if (state.value === 'speaking' && activeSpeakController === null) {
      state.value = mode.value === 'live' && ws !== null ? 'listening' : 'idle';
    }
  }

  function ensureTtsController(): DeepgramFluxTtsController {
    if (externalTts !== null) {
      return externalTts;
    }
    if (ownedTts === null) {
      ownedTts = createDeepgramFluxTts({
        ...configuredTtsOptions,
        getToken: configuredTtsOptions?.getToken ?? options.getToken,
        model: selectedTtsModel ?? configuredTtsOptions?.model,
        wsFactory: configuredTtsOptions?.wsFactory ?? wsFactory,
        audioPlayback: configuredTtsOptions?.audioPlayback ?? sharedPlaybackProxy,
        onSpeakingChange: (speaking) => {
          configuredTtsOptions?.onSpeakingChange?.(speaking);
          syncSpeakingState(speaking);
        },
        onError: (error) => {
          configuredTtsOptions?.onError?.(error);
          void handleRuntimeError(error);
        },
      });
    }
    return ownedTts;
  }

  if (configuredTtsOptions !== undefined) {
    ensureTtsController();
  }

  const stopExternalTtsWatch =
    externalTts !== null
      ? watch(
          () => externalTts.isSpeaking.value,
          (speaking) => {
            syncSpeakingState(speaking);
          },
          { flush: 'sync' },
        )
      : null;

  function activeTts(): DeepgramFluxTtsController | null {
    return externalTts ?? ownedTts;
  }

  function cancelTts(): void {
    activeTts()?.cancel();
    if (state.value === 'speaking' && activeSpeakController === null) {
      state.value = mode.value === 'live' && ws !== null ? 'listening' : 'idle';
    }
  }

  async function closeOwnedTts(): Promise<void> {
    if (ownedTts !== null) {
      const ttsToClose = ownedTts;
      ownedTts = null;
      await ttsToClose.close();
    }
  }

  function clearSpeculativeTurn(): void {
    if (speculativeTurn !== null) {
      speculativeTurn.controller.abort();
      speculativeTurn = null;
    }
  }

  function abortActiveTurnAndSpeak(): void {
    if (activeConnectController !== null) {
      activeConnectController.abort();
      activeConnectController = null;
    }
    if (activeTurnController !== null) {
      activeTurnController.abort();
      activeTurnController = null;
    }
    if (activeSpeakController !== null) {
      activeSpeakController.abort();
      activeSpeakController = null;
    }
  }

  function closeSocket(socket: SidekickVoiceWebSocket | null): void {
    if (socket === null) {
      return;
    }
    expectedClose = true;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close();
    } catch {
      // Ignore close errors during teardown.
    }
  }

  async function cleanupTransport(closePlaybackQueue: boolean): Promise<void> {
    const currentSocket = ws;
    ws = null;
    closeSocket(currentSocket);

    await capture.stop();

    const activePlayback = options.audioPlayback ?? internalPlayback;
    if (activePlayback !== null) {
      activePlayback.flush();
      if (closePlaybackQueue) {
        await activePlayback.close();
        if (options.audioPlayback === undefined) {
          internalPlaybackClosed = true;
        }
      }
    }
  }

  async function handleRuntimeError(error: Error): Promise<void> {
    sessionToken += 1;
    clearSpeculativeTurn();
    abortActiveTurnAndSpeak();
    cancelTts();
    await closeOwnedTts();
    await cleanupTransport(true);
    state.value = 'error';
    lastError.value = error;
    options.onError?.(error);
  }

  async function dispatchFinalLiveTurn(
    transcript: string,
    turnIndex: number | undefined,
    activeToken: number,
  ): Promise<void> {
    cancelTts();
    const controller = new AbortController();
    activeTurnController = controller;
    state.value = 'processing';

    try {
      await options.onTranscript?.(transcript, {
        mode: 'conversation',
        eager: false,
        turnIndex,
        signal: controller.signal,
      });
    } catch (error) {
      if (!controller.signal.aborted && activeToken === sessionToken) {
        await handleRuntimeError(toError(error));
      }
      return;
    } finally {
      if (activeTurnController === controller) {
        activeTurnController = null;
      }
    }

    if (
      activeToken === sessionToken &&
      !controller.signal.aborted &&
      state.value === 'processing'
    ) {
      state.value = 'listening';
    }
  }

  async function handleTurnInfo(
    message: Extract<DeepgramFluxServerMessage, { readonly type: 'TurnInfo' }>,
    activeToken: number,
  ): Promise<void> {
    if (activeToken !== sessionToken) {
      return;
    }

    switch (message.event) {
      case 'StartOfTurn': {
        const tts = activeTts();
        const wasSpeaking = state.value === 'speaking' || (tts?.isSpeaking.value ?? false);
        cancelTts();
        if (mode.value === 'live' && wasSpeaking) {
          if (tts === null) {
            resolvePlayback().flush();
          }
          abortActiveTurnAndSpeak();
          clearSpeculativeTurn();
          state.value = 'listening';
          options.onBargeIn?.();
        }
        interimTranscript.value = message.transcript;
        break;
      }

      case 'Update': {
        interimTranscript.value = message.transcript;
        break;
      }

      case 'EagerEndOfTurn': {
        interimTranscript.value = message.transcript;
        if (mode.value !== 'live') {
          return;
        }

        cancelTts();
        clearSpeculativeTurn();
        const controller = new AbortController();
        state.value = 'processing';

        const promise = Promise.resolve(
          options.onTranscript?.(message.transcript, {
            mode: 'conversation',
            eager: true,
            turnIndex: message.turn_index,
            signal: controller.signal,
          }),
        ).catch((error: unknown) => {
          if (controller.signal.aborted || activeToken !== sessionToken) {
            return;
          }
          void handleRuntimeError(toError(error));
        });

        speculativeTurn = {
          turnIndex: message.turn_index,
          transcript: message.transcript,
          controller,
          promise,
        };
        break;
      }

      case 'TurnResumed': {
        const tts = activeTts();
        cancelTts();
        if (speculativeTurn !== null) {
          clearSpeculativeTurn();
          if (state.value === 'speaking') {
            if (tts === null) {
              resolvePlayback().flush();
            }
            abortActiveTurnAndSpeak();
          }
          if (
            mode.value === 'live' &&
            (state.value === 'processing' || state.value === 'speaking')
          ) {
            state.value = 'listening';
          }
        } else if (mode.value === 'live' && state.value === 'processing') {
          state.value = 'listening';
        }
        if (message.transcript.length > 0) {
          interimTranscript.value = message.transcript;
        }
        break;
      }

      case 'EndOfTurn': {
        finalTranscript.value = message.transcript;
        interimTranscript.value = '';

        if (mode.value === 'ptt') {
          cancelTts();
          clearSpeculativeTurn();
          const controller = new AbortController();
          activeTurnController = controller;
          state.value = 'processing';

          try {
            await options.onTranscript?.(message.transcript, {
              mode: 'command',
              eager: false,
              turnIndex: message.turn_index,
              signal: controller.signal,
            });
          } catch (error) {
            if (!controller.signal.aborted && activeToken === sessionToken) {
              await handleRuntimeError(toError(error));
            }
            return;
          } finally {
            if (activeTurnController === controller) {
              activeTurnController = null;
            }
          }

          const postTranscriptState = getState();
          if (activeToken === sessionToken && postTranscriptState !== 'error') {
            await cleanupTransport(postTranscriptState !== 'speaking');
            if (postTranscriptState !== 'speaking') {
              state.value = 'idle';
            }
          }
          return;
        }

        if (message.transcript.trim().length > 0) {
          conversationHistory.value = [...conversationHistory.value, message.transcript];
        }

        const pendingSpeculative = speculativeTurn;
        if (
          pendingSpeculative !== null &&
          !pendingSpeculative.controller.signal.aborted &&
          pendingSpeculative.turnIndex === message.turn_index &&
          pendingSpeculative.transcript === message.transcript
        ) {
          speculativeTurn = null;
          activeTurnController = pendingSpeculative.controller;
          await pendingSpeculative.promise;
          if (activeTurnController === pendingSpeculative.controller) {
            activeTurnController = null;
          }
          if (
            activeToken === sessionToken &&
            !pendingSpeculative.controller.signal.aborted &&
            state.value === 'processing'
          ) {
            state.value = 'listening';
          }
          return;
        }

        clearSpeculativeTurn();
        await dispatchFinalLiveTurn(message.transcript, message.turn_index, activeToken);
        break;
      }
    }
  }

  function attachSocketHandlers(socket: SidekickVoiceWebSocket, activeToken: number): void {
    socket.onmessage = (event) => {
      if (activeToken !== sessionToken || ws !== socket) {
        return;
      }

      const parsed = parseFluxMessage(event.data);
      if (parsed === null) {
        return;
      }

      if (parsed.type === 'Error') {
        const errorMessage =
          parsed.description ?? parsed.message ?? parsed.code ?? 'Deepgram Flux error.';
        void handleRuntimeError(new Error(errorMessage));
        return;
      }

      if (parsed.type === 'TurnInfo') {
        void handleTurnInfo(parsed, activeToken);
      }
    };

    socket.onerror = () => {
      if (expectedClose || activeToken !== sessionToken || ws !== socket) {
        return;
      }
      void handleRuntimeError(new Error('Deepgram Flux WebSocket error.'));
    };

    socket.onclose = () => {
      if (expectedClose || activeToken !== sessionToken || ws !== socket) {
        return;
      }
      if (state.value !== 'idle' && state.value !== 'error') {
        void handleRuntimeError(new Error('Deepgram Flux WebSocket closed unexpectedly.'));
      }
    };
  }

  async function start(voiceMode: SidekickVoiceMode): Promise<void> {
    if (state.value !== 'idle' && state.value !== 'error') {
      await stop();
    }

    cancelTts();
    sessionToken += 1;
    const activeToken = sessionToken;

    state.value = 'connecting';
    mode.value = voiceMode;
    lastError.value = null;
    interimTranscript.value = '';
    finalTranscript.value = '';
    conversationHistory.value = [];

    let socket: SidekickVoiceWebSocket | null = null;

    try {
      const token = await options.getToken();
      if (activeToken !== sessionToken) {
        return;
      }

      const protocols = buildDeepgramSubprotocols(token.jwt);
      const url = buildDeepgramFluxUrl({
        mode: voiceMode,
        baseUrl: options.fluxUrl,
        model: options.model,
        encoding: options.encoding,
        sampleRate: options.sampleRate,
        eotThreshold: options.eotThreshold,
        eagerEotThreshold: options.eagerEotThreshold,
        eotTimeoutMs: options.eotTimeoutMs,
      });

      expectedClose = false;
      const openedSocket = wsFactory(url, protocols);
      socket = openedSocket;
      ws = openedSocket;

      const connectController = new AbortController();
      activeConnectController = connectController;
      try {
        await waitForSocketOpen(openedSocket, connectController.signal);
      } finally {
        if (activeConnectController === connectController) {
          activeConnectController = null;
        }
      }
      if (activeToken !== sessionToken) {
        closeSocket(openedSocket);
        ws = null;
        return;
      }

      attachSocketHandlers(openedSocket, activeToken);

      await capture.start((pcm16) => {
        if (
          activeToken === sessionToken &&
          ws === openedSocket &&
          openedSocket.readyState === WS_READY_STATE_OPEN
        ) {
          openedSocket.send(pcm16);
        }
      });

      if (activeToken !== sessionToken) {
        await capture.stop();
        closeSocket(socket);
        ws = null;
        return;
      }

      state.value = 'listening';
    } catch (error) {
      if (activeToken !== sessionToken) {
        closeSocket(socket);
        if (ws === socket) {
          ws = null;
        }
        await capture.stop();
        return;
      }

      const err = toError(error);
      await cleanupTransport(true);
      state.value = 'error';
      lastError.value = err;
      options.onError?.(err);
    }
  }

  function releasePTT(): void {
    if (mode.value !== 'ptt' || state.value !== 'listening') {
      return;
    }

    void capture.stop();
    if (ws !== null && ws.readyState === WS_READY_STATE_OPEN) {
      ws.send(createForceEndTurnMessage());
    }
    state.value = 'processing';
  }

  async function speak(chunks: AsyncIterable<ArrayBuffer> | ArrayBuffer[]): Promise<void> {
    cancelTts();
    if (activeSpeakController !== null) {
      activeSpeakController.abort();
      activeSpeakController = null;
    }
    const playback = resolvePlayback();
    playback.flush();

    const speakController = new AbortController();
    activeSpeakController = speakController;
    state.value = 'speaking';

    try {
      for await (const chunk of chunks) {
        if (speakController.signal.aborted) {
          break;
        }
        await playback.enqueue(chunk);
        if (speakController.signal.aborted) {
          break;
        }
      }
    } catch (error) {
      if (!speakController.signal.aborted) {
        await handleRuntimeError(toError(error));
      }
      return;
    } finally {
      if (activeSpeakController === speakController) {
        activeSpeakController = null;
      }
      if (!speakController.signal.aborted && state.value === 'speaking') {
        state.value = mode.value === 'live' && ws !== null ? 'listening' : 'idle';
      }
    }
  }

  async function pushSpokenDelta(
    delta: string,
    pushOptions?: DeepgramFluxTtsPushOptions,
  ): Promise<void> {
    if (pushOptions?.model !== undefined) {
      selectedTtsModel = pushOptions.model;
    }
    await ensureTtsController().pushDelta(delta, pushOptions);
  }

  async function flushSpoken(): Promise<void> {
    const controller = activeTts();
    if (controller === null) {
      return;
    }
    await controller.flush();
  }

  function setTtsModel(nextModel: string): void {
    selectedTtsModel = nextModel;
    ensureTtsController().setModel(nextModel);
  }

  async function stop(): Promise<void> {
    sessionToken += 1;
    clearSpeculativeTurn();
    abortActiveTurnAndSpeak();
    cancelTts();
    await closeOwnedTts();
    await cleanupTransport(true);
    state.value = 'idle';
    mode.value = null;
    interimTranscript.value = '';
  }

  function reset(): void {
    cancelTts();
    if (state.value !== 'idle' && state.value !== 'error') {
      void stop();
    }
    state.value = 'idle';
    mode.value = null;
    interimTranscript.value = '';
    finalTranscript.value = '';
    conversationHistory.value = [];
    lastError.value = null;
  }

  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      stopExternalTtsWatch?.();
      void stop();
    });
  }

  return {
    state,
    mode,
    interimTranscript,
    finalTranscript,
    conversationHistory,
    lastError,
    isSupported,
    start,
    releasePTT,
    speak,
    pushSpokenDelta,
    flushSpoken,
    setTtsModel,
    cancelTts,
    stop,
    reset,
  };
}
