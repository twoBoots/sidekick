import { ref, type Ref } from 'vue';
import { createBrowserAudioPlayback } from './audio.js';
import { buildDeepgramSubprotocols } from './flux.js';
import type {
  BuildDeepgramTtsUrlOptions,
  DeepgramFluxSentenceSplitter,
  DeepgramFluxTtsController,
  DeepgramFluxTtsOptions,
  DeepgramFluxTtsPushOptions,
  DeepgramTtsServerMessage,
  SidekickVoiceAudioPlayback,
  SidekickVoiceWebSocket,
  SidekickVoiceWebSocketFactory,
} from './types.js';

export const DEFAULT_DEEPGRAM_TTS_URL = 'wss://api.deepgram.com/v2/speak';
export const DEFAULT_DEEPGRAM_TTS_MODEL = 'flux-ross-en';
export const DEFAULT_DEEPGRAM_TTS_ENCODING = 'linear16';
export const DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE = 24000;

const WS_READY_STATE_OPEN = 1;
const FORBIDDEN_URL_TOKEN_PARAMS = new Set(['token', 'jwt', 'access_token', 'authorization']);
const SENTENCE_BOUNDARY_RE = /(?:([.!?])\s+)|(?:\r?\n+)/;

interface QueuedSentence {
  readonly sentence: string;
  readonly model: string;
  readonly generation: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }
  return new Error(typeof error === 'string' ? error : 'Unknown Deepgram TTS error.');
}

function validateModel(model: string): string {
  const trimmed = model.trim();
  if (trimmed.length === 0) {
    throw new Error('TTS model must be a non-empty string.');
  }
  return trimmed;
}

function validateTtsParams(params: {
  readonly sampleRate: number;
  readonly speed?: number;
  readonly expressivity?: number;
}): void {
  if (!Number.isFinite(params.sampleRate) || params.sampleRate <= 0) {
    throw new Error('sampleRate must be a positive finite number.');
  }

  if (params.speed !== undefined) {
    if (!Number.isFinite(params.speed) || params.speed < 0.5 || params.speed > 1.5) {
      throw new Error('speed must be a finite number between 0.5 and 1.5.');
    }
  }

  if (params.expressivity !== undefined) {
    if (
      !Number.isInteger(params.expressivity) ||
      params.expressivity < -2 ||
      params.expressivity > 2
    ) {
      throw new Error('expressivity must be an integer between -2 and 2.');
    }
  }
}

function defaultWebSocketFactory(url: string, protocols: string[]): SidekickVoiceWebSocket {
  if (typeof WebSocket === 'undefined') {
    throw new Error('WebSocket is not supported in this environment.');
  }
  return new WebSocket(url, protocols) as unknown as SidekickVoiceWebSocket;
}

async function extractAudioChunk(data: unknown): Promise<ArrayBuffer | null> {
  if (data instanceof ArrayBuffer) {
    return data;
  }
  if (ArrayBuffer.isView(data)) {
    const copy = new Uint8Array(data.byteLength);
    copy.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    return copy.buffer;
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return data.arrayBuffer();
  }
  return null;
}

function waitForSocketOpen(socket: SidekickVoiceWebSocket, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve();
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
      resolve();
    };

    signal.addEventListener('abort', onAbort, { once: true });

    socket.onopen = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };

    socket.onerror = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error('Deepgram TTS WebSocket failed to connect.'));
    };

    socket.onclose = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new Error('Deepgram TTS WebSocket closed before opening.'));
    };
  });
}

/**
 * Builds a Deepgram Flux TTS (`speak.v2`) WebSocket URL while stripping forbidden token params.
 */
export function buildDeepgramTtsUrl(options: BuildDeepgramTtsUrlOptions = {}): string {
  const url = new URL(options.baseUrl ?? DEFAULT_DEEPGRAM_TTS_URL);

  for (const key of Array.from(url.searchParams.keys())) {
    if (FORBIDDEN_URL_TOKEN_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  }

  const model = validateModel(options.model ?? DEFAULT_DEEPGRAM_TTS_MODEL);
  const encoding = options.encoding ?? DEFAULT_DEEPGRAM_TTS_ENCODING;
  const sampleRate = options.sampleRate ?? DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE;

  validateTtsParams({
    sampleRate,
    speed: options.speed,
    expressivity: options.expressivity,
  });

  url.searchParams.set('model', model);
  url.searchParams.set('encoding', encoding);
  url.searchParams.set('sample_rate', String(sampleRate));

  if (options.speed !== undefined) {
    url.searchParams.set('speed', String(options.speed));
  }
  if (options.expressivity !== undefined) {
    url.searchParams.set('expressivity', String(options.expressivity));
  }

  return url.toString();
}

/**
 * Creates a Deepgram `speak.v2` `Speak` JSON control message.
 */
export function createSpeakMessage(text: string): string {
  return JSON.stringify({ type: 'Speak', text });
}

/**
 * Creates a Deepgram `speak.v2` `Flush` JSON control message.
 */
export function createFlushMessage(): string {
  return JSON.stringify({ type: 'Flush' });
}

/**
 * Creates a Deepgram `speak.v2` `Interrupt` JSON control message for instant barge-in.
 */
export function createInterruptMessage(): string {
  return JSON.stringify({ type: 'Interrupt' });
}

/**
 * Creates a Deepgram `speak.v2` `Close` JSON control message.
 */
export function createCloseMessage(): string {
  return JSON.stringify({ type: 'Close' });
}

/**
 * Safely parses an incoming Deepgram `speak.v2` WebSocket JSON payload without throwing.
 */
export function parseTtsServerMessage(raw: unknown): DeepgramTtsServerMessage | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) {
    return null;
  }

  const rawType = optionalString(parsed.type);

  switch (rawType) {
    case 'SpeechStarted':
      return {
        type: 'SpeechStarted',
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    case 'SpeechMetadata':
      return {
        type: 'SpeechMetadata',
        model_name: optionalString(parsed.model_name),
        model_uuid: optionalString(parsed.model_uuid),
        sample_rate: optionalNumber(parsed.sample_rate),
        encoding: optionalString(parsed.encoding),
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    case 'Flushed':
      return {
        type: 'Flushed',
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    case 'Cleared':
      return {
        type: 'Cleared',
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    case 'Warning':
      return {
        type: 'Warning',
        code: optionalString(parsed.code),
        description: optionalString(parsed.description),
        message: optionalString(parsed.message),
        warn_code: optionalString(parsed.warn_code),
        warn_msg: optionalString(parsed.warn_msg),
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    case 'Error':
      return {
        type: 'Error',
        code: optionalString(parsed.code),
        description: optionalString(parsed.description),
        message: optionalString(parsed.message),
        err_code: optionalString(parsed.err_code),
        err_msg: optionalString(parsed.err_msg),
        sequence_id: optionalNumber(parsed.sequence_id),
      };

    default:
      return {
        type: 'Unknown',
        rawType,
        payload: parsed,
      };
  }
}

/**
 * Creates an incremental sentence splitter that emits complete sentences from streamed text
 * deltas on `.`, `!`, or `?` followed by whitespace, or on newline boundaries.
 */
export function createSentenceSplitter(): DeepgramFluxSentenceSplitter {
  let buffer = '';

  function push(delta: string): string[] {
    if (delta.length === 0) {
      return [];
    }

    buffer += delta;
    const sentences: string[] = [];

    while (true) {
      const match = SENTENCE_BOUNDARY_RE.exec(buffer);
      if (match === null) {
        break;
      }

      const punctuationOffset = match[1] !== undefined ? 1 : 0;
      const sentence = buffer.slice(0, match.index + punctuationOffset).trim();
      buffer = buffer.slice(match.index + match[0].length);

      if (sentence.length > 0) {
        sentences.push(sentence);
      }
    }

    return sentences;
  }

  function flush(): string | null {
    const trimmed = buffer.trim();
    buffer = '';
    return trimmed.length > 0 ? trimmed : null;
  }

  function reset(): void {
    buffer = '';
  }

  return {
    push,
    flush,
    reset,
  };
}

/**
 * Creates a Deepgram Flux TTS (`speak.v2`) streaming adapter supporting direct browser WebSockets
 * with `['token', jwt]` authentication or an optional host-supplied `audioSource`.
 */
export function createDeepgramFluxTts(options: DeepgramFluxTtsOptions): DeepgramFluxTtsController {
  if (options.audioSource === undefined && options.getToken === undefined) {
    throw new Error('Deepgram Flux TTS requires either getToken or audioSource.');
  }

  const sampleRate = options.sampleRate ?? DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE;
  validateTtsParams({
    sampleRate,
    speed: options.speed,
    expressivity: options.expressivity,
  });

  const model: Ref<string> = ref(validateModel(options.model ?? DEFAULT_DEEPGRAM_TTS_MODEL));
  const isSpeaking: Ref<boolean> = ref(false);

  const wsFactory: SidekickVoiceWebSocketFactory = options.wsFactory ?? defaultWebSocketFactory;
  const splitter = createSentenceSplitter();
  const pendingSentences: QueuedSentence[] = [];

  let internalPlayback: SidekickVoiceAudioPlayback | null = null;
  let ws: SidekickVoiceWebSocket | null = null;
  let connectedModel: string | null = null;
  let activeRunController: AbortController | null = null;
  let drainPromise: Promise<void> | null = null;
  let generation = 0;
  let closed = false;

  function setSpeaking(next: boolean): void {
    if (isSpeaking.value !== next) {
      isSpeaking.value = next;
      options.onSpeakingChange?.(next);
    }
  }

  function resolvePlayback(): SidekickVoiceAudioPlayback {
    if (options.audioPlayback !== undefined) {
      return options.audioPlayback;
    }
    if (internalPlayback === null) {
      internalPlayback = createBrowserAudioPlayback({ sampleRate });
    }
    return internalPlayback;
  }

  function flushPlaybackIfReady(): void {
    if (options.audioPlayback !== undefined) {
      options.audioPlayback.flush();
    } else if (internalPlayback !== null) {
      internalPlayback.flush();
    }
  }

  function closeSocketCleanly(socket: SidekickVoiceWebSocket | null, sendClose: boolean): void {
    if (socket === null) {
      return;
    }
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    if (sendClose && socket.readyState === WS_READY_STATE_OPEN) {
      try {
        socket.send(createCloseMessage());
      } catch {
        // Ignore send errors while closing socket.
      }
    }
    try {
      socket.close();
    } catch {
      // Ignore close errors during teardown.
    }
  }

  function attachIdleHandlers(socket: SidekickVoiceWebSocket): void {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = () => {
      if (ws === socket) {
        ws = null;
        connectedModel = null;
      }
    };
    socket.onclose = () => {
      if (ws === socket) {
        ws = null;
        connectedModel = null;
      }
    };
  }

  async function ensureSocket(
    targetModel: string,
    itemGeneration: number,
    signal: AbortSignal,
  ): Promise<SidekickVoiceWebSocket | null> {
    if (ws !== null && (ws.readyState !== WS_READY_STATE_OPEN || connectedModel !== targetModel)) {
      const stale = ws;
      ws = null;
      connectedModel = null;
      closeSocketCleanly(stale, stale.readyState === WS_READY_STATE_OPEN);
    }

    if (ws !== null) {
      return ws;
    }

    const getToken = options.getToken;
    if (getToken === undefined) {
      throw new Error('Deepgram Flux TTS requires getToken when audioSource is not provided.');
    }

    const token = await getToken();
    if (closed || signal.aborted || itemGeneration !== generation) {
      return null;
    }

    const url = buildDeepgramTtsUrl({
      baseUrl: options.ttsUrl,
      model: targetModel,
      encoding: options.encoding,
      sampleRate,
      speed: options.speed,
      expressivity: options.expressivity,
    });
    const protocols = buildDeepgramSubprotocols(token.jwt);
    const socket = wsFactory(url, protocols);
    ws = socket;
    connectedModel = targetModel;

    await waitForSocketOpen(socket, signal);

    if (closed || signal.aborted || itemGeneration !== generation || ws !== socket) {
      if (ws === socket) {
        ws = null;
        connectedModel = null;
      }
      closeSocketCleanly(socket, false);
      return null;
    }

    return socket;
  }

  async function synthesiseViaWebSocket(item: QueuedSentence, signal: AbortSignal): Promise<void> {
    const socket = await ensureSocket(item.model, item.generation, signal);
    if (socket === null || closed || signal.aborted || item.generation !== generation) {
      return;
    }

    const playback = resolvePlayback();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let streamAborted = false;
      let enqueueChain = Promise.resolve();

      const cleanup = () => {
        signal.removeEventListener('abort', onAbort);
      };

      const finishSuccess = () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        if (ws === socket) {
          attachIdleHandlers(socket);
        }
        void enqueueChain.then(resolve, reject);
      };

      const finishError = (error: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        streamAborted = true;
        cleanup();
        if (ws === socket) {
          ws = null;
          connectedModel = null;
        }
        closeSocketCleanly(socket, false);
        reject(error);
      };

      const onAbort = () => {
        streamAborted = true;
        finishSuccess();
      };

      signal.addEventListener('abort', onAbort, { once: true });

      socket.onmessage = (event) => {
        if (
          settled ||
          streamAborted ||
          closed ||
          signal.aborted ||
          item.generation !== generation ||
          ws !== socket
        ) {
          return;
        }

        if (typeof event.data === 'string') {
          const parsed = parseTtsServerMessage(event.data);
          if (parsed === null) {
            return;
          }
          if (parsed.type === 'Flushed' || parsed.type === 'Cleared') {
            finishSuccess();
            return;
          }
          if (parsed.type === 'Error') {
            const msg =
              parsed.description ??
              parsed.message ??
              parsed.err_msg ??
              parsed.code ??
              'Deepgram TTS error.';
            finishError(new Error(msg));
          }
          return;
        }

        const payload = event.data;
        enqueueChain = enqueueChain.then(async () => {
          if (streamAborted || closed || signal.aborted || item.generation !== generation) {
            return;
          }
          const chunk = await extractAudioChunk(payload);
          if (
            chunk === null ||
            streamAborted ||
            closed ||
            signal.aborted ||
            item.generation !== generation
          ) {
            return;
          }
          await playback.enqueue(chunk);
        });
        enqueueChain.catch((err: unknown) => {
          finishError(toError(err));
        });
      };

      socket.onerror = () => {
        if (closed || signal.aborted || item.generation !== generation) {
          streamAborted = true;
          finishSuccess();
          return;
        }
        finishError(new Error('Deepgram TTS WebSocket error.'));
      };

      socket.onclose = () => {
        if (ws === socket) {
          ws = null;
          connectedModel = null;
        }
        if (closed || signal.aborted || item.generation !== generation) {
          streamAborted = true;
          finishSuccess();
          return;
        }
        finishError(new Error('Deepgram TTS WebSocket closed unexpectedly.'));
      };

      try {
        socket.send(createSpeakMessage(item.sentence));
        socket.send(createFlushMessage());
      } catch (err) {
        finishError(toError(err));
      }
    });
  }

  async function synthesiseViaAudioSource(
    item: QueuedSentence,
    signal: AbortSignal,
  ): Promise<void> {
    const audioSource = options.audioSource;
    if (audioSource === undefined) {
      return;
    }

    const playback = resolvePlayback();
    const chunks = await audioSource(item.sentence, {
      model: item.model,
      speed: options.speed,
      expressivity: options.expressivity,
      signal,
    });

    for await (const chunk of chunks) {
      if (closed || signal.aborted || item.generation !== generation) {
        break;
      }
      await playback.enqueue(chunk);
    }
  }

  function startDrainIfNeeded(): Promise<void> {
    if (drainPromise !== null) {
      return drainPromise;
    }
    if (pendingSentences.length === 0) {
      return Promise.resolve();
    }

    setSpeaking(true);

    const run = async (): Promise<void> => {
      while (pendingSentences.length > 0 && !closed) {
        const next = pendingSentences.shift();
        if (next === undefined || next.generation !== generation) {
          continue;
        }

        const controller = new AbortController();
        activeRunController = controller;

        try {
          if (options.audioSource !== undefined) {
            await synthesiseViaAudioSource(next, controller.signal);
          } else {
            await synthesiseViaWebSocket(next, controller.signal);
          }
        } catch (error) {
          if (!controller.signal.aborted && next.generation === generation && !closed) {
            pendingSentences.length = 0;
            setSpeaking(false);
            options.onError?.(toError(error));
            return;
          }
        } finally {
          if (activeRunController === controller) {
            activeRunController = null;
          }
        }
      }

      setSpeaking(false);
    };

    drainPromise = run().finally(() => {
      drainPromise = null;
    });

    return drainPromise;
  }

  function setModel(nextModel: string): void {
    const validated = validateModel(nextModel);
    model.value = validated;

    if (ws !== null && connectedModel !== null && connectedModel !== validated) {
      const stale = ws;
      ws = null;
      connectedModel = null;
      closeSocketCleanly(stale, stale.readyState === WS_READY_STATE_OPEN);
    }
  }

  async function pushDelta(delta: string, pushOptions?: DeepgramFluxTtsPushOptions): Promise<void> {
    if (closed) {
      return;
    }

    if (pushOptions?.model !== undefined && pushOptions.model !== model.value) {
      setModel(pushOptions.model);
    }

    const sentences = splitter.push(delta);
    if (pushOptions?.final === true) {
      const trailing = splitter.flush();
      if (trailing !== null) {
        sentences.push(trailing);
      }
    }

    if (sentences.length === 0) {
      await (drainPromise ?? Promise.resolve());
      return;
    }

    const targetModel = model.value;
    const activeGen = generation;
    for (const sentence of sentences) {
      pendingSentences.push({
        sentence,
        model: targetModel,
        generation: activeGen,
      });
    }

    await startDrainIfNeeded();
  }

  async function flush(): Promise<void> {
    if (closed) {
      return;
    }

    const trailing = splitter.flush();
    if (trailing !== null) {
      pendingSentences.push({
        sentence: trailing,
        model: model.value,
        generation,
      });
    }

    await startDrainIfNeeded();
  }

  function cancel(): void {
    generation += 1;
    splitter.reset();
    pendingSentences.length = 0;

    if (activeRunController !== null) {
      activeRunController.abort();
      activeRunController = null;
    }

    if (ws !== null && ws.readyState === WS_READY_STATE_OPEN) {
      try {
        ws.send(createInterruptMessage());
      } catch {
        // Ignore send errors on closing/broken socket.
      }
    }

    flushPlaybackIfReady();
    setSpeaking(false);
  }

  async function close(): Promise<void> {
    if (closed) {
      return;
    }
    closed = true;
    cancel();

    const currentSocket = ws;
    ws = null;
    connectedModel = null;
    closeSocketCleanly(currentSocket, true);

    if (internalPlayback !== null) {
      const playbackToClose = internalPlayback;
      internalPlayback = null;
      await playbackToClose.close();
    }
  }

  return {
    model,
    isSpeaking,
    setModel,
    pushDelta,
    flush,
    cancel,
    close,
  };
}
