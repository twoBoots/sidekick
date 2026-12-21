import { effectScope } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { createDeepgramFluxTts } from './tts.js';
import { useSidekickVoice } from './useSidekickVoice.js';
import type {
  DeepgramFluxTtsController,
  DeepgramFluxTtsOptions,
  SidekickVoiceAudioCapture,
  SidekickVoiceAudioPlayback,
  SidekickVoiceToken,
  SidekickVoiceWebSocket,
  SidekickVoiceWebSocketFactory,
} from './types.js';

interface MockSocket extends SidekickVoiceWebSocket {
  readyState: number;
  sentMessages: Array<string | ArrayBuffer | ArrayBufferView>;
  closeCalls: Array<{ code?: number; reason?: string }>;
  triggerOpen(): void;
  triggerMessage(payload: unknown): void;
  triggerError(event?: unknown): void;
  triggerClose(event?: unknown): void;
}

async function* createFailingTtsStream(): AsyncGenerator<ArrayBuffer> {
  yield new ArrayBuffer(8);
  throw new Error('TTS stream broke');
}

async function* createControlledTtsStream(gate: Promise<void>): AsyncGenerator<ArrayBuffer> {
  yield new ArrayBuffer(16);
  await gate;
  yield new ArrayBuffer(16);
}

function createVoiceTestHarness(options?: {
  token?: SidekickVoiceToken;
  onTranscript?: (
    transcript: string,
    context: {
      mode: 'command' | 'conversation';
      eager: boolean;
      turnIndex?: number;
      signal: AbortSignal;
    },
  ) => Promise<void> | void;
  onBargeIn?: () => void;
  onError?: (error: Error) => void;
  tts?: DeepgramFluxTtsOptions | DeepgramFluxTtsController;
}) {
  const sockets: Array<{ url: string; protocols: string[]; socket: MockSocket }> = [];

  const wsFactory: SidekickVoiceWebSocketFactory = vi.fn((url: string, protocols: string[]) => {
    const socket: MockSocket = {
      readyState: 0,
      sentMessages: [],
      closeCalls: [],
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send(data) {
        this.sentMessages.push(data);
      },
      close(code?: number, reason?: string) {
        this.readyState = 3;
        this.closeCalls.push({ code, reason });
      },
      triggerOpen() {
        this.readyState = 1;
        this.onopen?.({});
      },
      triggerMessage(payload: unknown) {
        if (
          payload instanceof ArrayBuffer ||
          ArrayBuffer.isView(payload) ||
          (typeof Blob !== 'undefined' && payload instanceof Blob)
        ) {
          this.onmessage?.({ data: payload });
          return;
        }
        this.onmessage?.({
          data: typeof payload === 'string' ? payload : JSON.stringify(payload),
        });
      },
      triggerError(event = {}) {
        this.onerror?.(event);
      },
      triggerClose(event = {}) {
        this.readyState = 3;
        this.onclose?.(event);
      },
    };
    sockets.push({ url, protocols, socket });
    return socket;
  });

  let onChunkCallback: ((pcm16: ArrayBuffer) => void) | null = null;
  const audioCapture = {
    start: vi.fn(async (onChunk: (pcm16: ArrayBuffer) => void) => {
      onChunkCallback = onChunk;
    }),
    stop: vi.fn(async () => {
      onChunkCallback = null;
    }),
    emitChunk(chunk: ArrayBuffer) {
      onChunkCallback?.(chunk);
    },
  } satisfies SidekickVoiceAudioCapture & { emitChunk(chunk: ArrayBuffer): void };

  const enqueuedChunks: ArrayBuffer[] = [];
  const audioPlayback = {
    enqueuedChunks,
    enqueue: vi.fn(async (chunk: ArrayBuffer) => {
      enqueuedChunks.push(chunk);
    }),
    flush: vi.fn(() => {}),
    close: vi.fn(async () => {}),
  } satisfies SidekickVoiceAudioPlayback & { enqueuedChunks: ArrayBuffer[] };

  const getToken = vi.fn(
    async (): Promise<SidekickVoiceToken> =>
      options?.token ?? { jwt: 'ephemeral-jwt-123', expiresAt: 1_800_000_000 },
  );

  const voice = useSidekickVoice({
    getToken,
    onTranscript: options?.onTranscript,
    onBargeIn: options?.onBargeIn,
    onError: options?.onError,
    wsFactory,
    audioCapture,
    audioPlayback,
    tts: options?.tts,
  });

  return {
    voice,
    sockets,
    wsFactory,
    audioCapture,
    audioPlayback,
    getToken,
  };
}

describe('useSidekickVoice', () => {
  it('connects using ephemeral JWT subprotocol without placing tokens in URL query params', async () => {
    const harness = createVoiceTestHarness();
    expect(harness.voice.state.value).toBe('idle');
    expect(harness.voice.isSupported.value).toBe(true);

    const startPromise = harness.voice.start('ptt');
    expect(harness.voice.state.value).toBe('connecting');

    await vi.waitFor(() => {
      expect(harness.sockets).toHaveLength(1);
    });

    const { url, protocols, socket } = harness.sockets[0]!;
    expect(url).not.toContain('ephemeral-jwt-123');
    expect(url).toContain('eot_threshold=1.0');
    expect(url).not.toContain('eager_eot_threshold');
    expect(protocols).toEqual(['token', 'ephemeral-jwt-123']);

    socket.triggerOpen();
    await startPromise;

    expect(harness.voice.state.value).toBe('listening');
    expect(harness.voice.mode.value).toBe('ptt');

    const pcm = new ArrayBuffer(8);
    harness.audioCapture.emitChunk(pcm);
    expect(socket.sentMessages).toEqual([pcm]);
  });

  it('completes a Push-to-Talk turn on releasePTT with ForceEndTurn and command dispatch', async () => {
    const onTranscript = vi.fn(async () => {});
    const harness = createVoiceTestHarness({ onTranscript });

    const startPromise = harness.voice.start('ptt');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { socket } = harness.sockets[0]!;
    socket.triggerOpen();
    await startPromise;

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'Update',
      transcript: 'filter open tasks',
      turn_index: 0,
    });
    expect(harness.voice.interimTranscript.value).toBe('filter open tasks');

    // EagerEndOfTurn should not dispatch early in PTT mode
    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EagerEndOfTurn',
      transcript: 'filter open tasks',
      turn_index: 0,
    });
    expect(onTranscript).not.toHaveBeenCalled();

    harness.voice.releasePTT();
    expect(harness.voice.state.value).toBe('processing');
    expect(socket.sentMessages).toContain('{"type":"ForceEndTurn"}');

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EndOfTurn',
      transcript: 'filter open tasks',
      turn_index: 0,
    });

    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('idle');
    });

    expect(harness.voice.finalTranscript.value).toBe('filter open tasks');
    expect(harness.voice.interimTranscript.value).toBe('');
    expect(onTranscript).toHaveBeenCalledTimes(1);
    expect(onTranscript).toHaveBeenCalledWith(
      'filter open tasks',
      expect.objectContaining({
        mode: 'command',
        eager: false,
        turnIndex: 0,
      }),
    );
    expect(harness.audioCapture.stop).toHaveBeenCalled();
    expect(socket.closeCalls).toHaveLength(1);
  });

  it('handles live EagerEndOfTurn speculative execution and aborts on TurnResumed', async () => {
    const signals: AbortSignal[] = [];
    const onTranscript = vi.fn(
      (_transcript: string, ctx: { signal: AbortSignal }) =>
        new Promise<void>((resolve) => {
          signals.push(ctx.signal);
          ctx.signal.addEventListener('abort', () => resolve(), { once: true });
        }),
    );

    const harness = createVoiceTestHarness({ onTranscript });
    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { url, socket } = harness.sockets[0]!;
    expect(url).toContain('eot_threshold=0.7');
    expect(url).toContain('eager_eot_threshold=0.5');

    socket.triggerOpen();
    await startPromise;

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EagerEndOfTurn',
      transcript: 'show me',
      turn_index: 1,
    });

    expect(harness.voice.state.value).toBe('processing');
    expect(onTranscript).toHaveBeenCalledWith(
      'show me',
      expect.objectContaining({
        mode: 'conversation',
        eager: true,
        turnIndex: 1,
      }),
    );
    expect(signals[0]!.aborted).toBe(false);

    // User resumes speaking -> abort speculative request and return to listening
    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'TurnResumed',
      transcript: 'show me active',
      turn_index: 1,
    });

    expect(signals[0]!.aborted).toBe(true);
    expect(harness.voice.state.value).toBe('listening');
    expect(harness.voice.interimTranscript.value).toBe('show me active');
  });

  it('reuses matching speculative EagerEndOfTurn promise on EndOfTurn and updates conversationHistory', async () => {
    let resolveTurn!: () => void;
    const onTranscript = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveTurn = resolve;
        }),
    );

    const harness = createVoiceTestHarness({ onTranscript });
    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { socket } = harness.sockets[0]!;
    socket.triggerOpen();
    await startPromise;

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EagerEndOfTurn',
      transcript: 'summarize today',
      turn_index: 0,
    });
    expect(onTranscript).toHaveBeenCalledTimes(1);

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EndOfTurn',
      transcript: 'summarize today',
      turn_index: 0,
    });

    // Reused speculative turn: no duplicate onTranscript invocation
    expect(onTranscript).toHaveBeenCalledTimes(1);
    expect(harness.voice.conversationHistory.value).toEqual(['summarize today']);

    resolveTurn();
    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('listening');
    });
  });

  it('aborts stale speculative turn if EndOfTurn transcript changed and dispatches final turn', async () => {
    const signals: AbortSignal[] = [];
    const onTranscript = vi.fn((_text: string, ctx: { eager: boolean; signal: AbortSignal }) => {
      signals.push(ctx.signal);
      if (ctx.eager) {
        return new Promise<void>(() => {});
      }
      return Promise.resolve();
    });

    const harness = createVoiceTestHarness({ onTranscript });
    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { socket } = harness.sockets[0]!;
    socket.triggerOpen();
    await startPromise;

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EagerEndOfTurn',
      transcript: 'list tasks',
      turn_index: 0,
    });
    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'EndOfTurn',
      transcript: 'list tasks assigned to me',
      turn_index: 0,
    });

    expect(signals[0]!.aborted).toBe(true);
    expect(onTranscript).toHaveBeenCalledTimes(2);
    expect(onTranscript).toHaveBeenLastCalledWith(
      'list tasks assigned to me',
      expect.objectContaining({
        mode: 'conversation',
        eager: false,
        turnIndex: 0,
      }),
    );

    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('listening');
    });
    expect(harness.voice.conversationHistory.value).toEqual(['list tasks assigned to me']);
  });

  it('performs native barge-in on StartOfTurn while speaking in live mode', async () => {
    const onBargeIn = vi.fn();
    const harness = createVoiceTestHarness({ onBargeIn });

    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { socket } = harness.sockets[0]!;
    socket.triggerOpen();
    await startPromise;

    let releaseSecondChunk!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseSecondChunk = resolve;
    });

    const speakPromise = harness.voice.speak(createControlledTtsStream(gate));
    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('speaking');
      expect(harness.audioPlayback.enqueuedChunks).toHaveLength(1);
    });

    harness.audioPlayback.flush.mockClear();

    socket.triggerMessage({
      type: 'TurnInfo',
      event: 'StartOfTurn',
      transcript: 'wait',
      turn_index: 1,
    });

    expect(harness.audioPlayback.flush).toHaveBeenCalledTimes(1);
    expect(onBargeIn).toHaveBeenCalledTimes(1);
    expect(harness.voice.state.value).toBe('listening');

    releaseSecondChunk();
    await speakPromise;
    // Second chunk must not be enqueued after barge-in abort
    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(1);
    expect(harness.voice.state.value).toBe('listening');
  });

  it('transitions to error on token, WebSocket, or capture failures and recovers on reset()', async () => {
    const onError = vi.fn();
    const harness = createVoiceTestHarness({ onError });
    harness.getToken.mockRejectedValueOnce(new Error('Token minting failed'));

    await harness.voice.start('live');

    expect(harness.voice.state.value).toBe('error');
    expect(harness.voice.lastError.value?.message).toBe('Token minting failed');
    expect(onError).toHaveBeenCalledTimes(1);

    harness.voice.reset();
    expect(harness.voice.state.value).toBe('idle');
    expect(harness.voice.lastError.value).toBeNull();
    expect(harness.voice.mode.value).toBeNull();

    // Flux server Error message also moves cleanly to error state
    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    harness.sockets[0]!.socket.triggerOpen();
    await startPromise;

    harness.sockets[0]!.socket.triggerMessage({
      type: 'Error',
      code: 'BAD_STREAM',
      description: 'Audio stream rejected',
    });

    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('error');
    });
    expect(harness.voice.lastError.value?.message).toBe('Audio stream rejected');
    expect(harness.audioCapture.stop).toHaveBeenCalled();
  });

  it('tears down all resources deterministically when stop() is called or Vue scope disposes', async () => {
    const scope = effectScope();
    let harness!: ReturnType<typeof createVoiceTestHarness>;

    scope.run(() => {
      harness = createVoiceTestHarness();
    });

    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const { socket } = harness.sockets[0]!;
    socket.triggerOpen();
    await startPromise;

    expect(harness.voice.state.value).toBe('listening');

    scope.stop();
    await vi.waitFor(() => {
      expect(harness.voice.state.value).toBe('idle');
    });

    expect(harness.audioCapture.stop).toHaveBeenCalled();
    expect(harness.audioPlayback.flush).toHaveBeenCalled();
    expect(harness.audioPlayback.close).toHaveBeenCalled();
    expect(socket.closeCalls).toHaveLength(1);
  });

  it('handles Update messages, unexpected socket error/close, releasePTT no-ops, and restart/reset while active', async () => {
    const onError = vi.fn();
    const harness = createVoiceTestHarness({ onError });

    // releasePTT is a no-op when idle
    harness.voice.releasePTT();
    expect(harness.voice.state.value).toBe('idle');

    const start1 = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const socket1 = harness.sockets[0]!.socket;
    socket1.triggerOpen();
    await start1;

    // Connected, malformed, and Update messages
    socket1.triggerMessage({ type: 'Connected', request_id: 'req-1' });
    socket1.triggerMessage('not-json');
    socket1.triggerMessage({ type: 'TurnInfo', event: 'Update', transcript: 'working on' });
    expect(harness.voice.interimTranscript.value).toBe('working on');

    // Calling start() while already listening stops the prior session first
    const start2 = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));
    const socket2 = harness.sockets[1]!.socket;
    socket2.triggerOpen();
    await start2;
    expect(socket1.closeCalls).toHaveLength(1);

    // Unexpected WebSocket error transitions to error
    socket2.triggerError({});
    await vi.waitFor(() => expect(harness.voice.state.value).toBe('error'));
    expect(onError).toHaveBeenCalled();

    // Unexpected WebSocket close transitions to error
    const start3 = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(3));
    const socket3 = harness.sockets[2]!.socket;
    socket3.triggerOpen();
    await start3;

    socket3.triggerClose({});
    await vi.waitFor(() => expect(harness.voice.state.value).toBe('error'));

    // reset() while listening tears down cleanly
    const start4 = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(4));
    harness.sockets[3]!.socket.triggerOpen();
    await start4;
    harness.voice.reset();
    expect(harness.voice.state.value).toBe('idle');
    expect(harness.voice.mode.value).toBeNull();
  });

  it('handles stop() during connecting, speak() completion and error, and onTranscript errors', async () => {
    const onError = vi.fn();
    const onTranscript = vi.fn().mockRejectedValueOnce(new Error('Agent failed'));
    const harness = createVoiceTestHarness({ onError, onTranscript });

    // Cancel while socket is still connecting
    const connectingPromise = harness.voice.start('ptt');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    await harness.voice.stop();
    harness.sockets[0]!.socket.triggerOpen();
    await connectingPromise;
    expect(harness.voice.state.value).toBe('idle');

    // PTT onTranscript failure transitions to error
    const pttStart = harness.voice.start('ptt');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));
    const pttSocket = harness.sockets[1]!.socket;
    pttSocket.triggerOpen();
    await pttStart;
    harness.voice.releasePTT();
    pttSocket.triggerMessage({ type: 'TurnInfo', event: 'EndOfTurn', transcript: 'fail me' });
    await vi.waitFor(() => expect(harness.voice.state.value).toBe('error'));
    expect(harness.voice.lastError.value?.message).toBe('Agent failed');

    // speak() completes to idle when not in live mode
    harness.voice.reset();
    await harness.voice.speak([new ArrayBuffer(8)]);
    expect(harness.voice.state.value).toBe('idle');

    // speak() error transitions to error
    await harness.voice.speak(createFailingTtsStream());
    expect(harness.voice.state.value).toBe('error');
    expect(harness.voice.lastError.value?.message).toBe('TTS stream broke');
  });

  it('integrates Flux TTS pushSpokenDelta, flushSpoken, and setTtsModel', async () => {
    const harness = createVoiceTestHarness({
      tts: { model: 'flux-ross-en', speed: 1.05, expressivity: 1 },
    });

    const startPromise = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    harness.sockets[0]!.socket.triggerOpen();
    await startPromise;

    // Stream deltas sentence-by-sentence before final:true
    const deltaPromise = harness.voice.pushSpokenDelta('First sentence. Second');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));

    const ttsEntry1 = harness.sockets[1]!;
    expect(new URL(ttsEntry1.url).pathname).toBe('/v2/speak');
    expect(new URL(ttsEntry1.url).searchParams.get('model')).toBe('flux-ross-en');
    expect(ttsEntry1.protocols).toEqual(['token', 'ephemeral-jwt-123']);
    expect(harness.voice.state.value).toBe('speaking');

    ttsEntry1.socket.triggerOpen();
    await vi.waitFor(() => expect(ttsEntry1.socket.sentMessages).toHaveLength(2));
    ttsEntry1.socket.triggerMessage(new ArrayBuffer(12));
    ttsEntry1.socket.triggerMessage({ type: 'Flushed' });
    await deltaPromise;

    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(1);
    expect(harness.voice.state.value).toBe('listening');

    // Switch voice model between turns and flush remaining buffered sentence
    harness.voice.setTtsModel('flux-sharon-en');
    expect(ttsEntry1.socket.closeCalls).toHaveLength(1);

    const flushPromise = harness.voice.flushSpoken();
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(3));
    const ttsEntry2 = harness.sockets[2]!;
    expect(new URL(ttsEntry2.url).searchParams.get('model')).toBe('flux-sharon-en');
    ttsEntry2.socket.triggerOpen();
    await vi.waitFor(() => expect(ttsEntry2.socket.sentMessages).toHaveLength(2));
    expect(ttsEntry2.socket.sentMessages[0]).toBe('{"type":"Speak","text":"Second"}');
    ttsEntry2.socket.triggerMessage(new ArrayBuffer(8));
    ttsEntry2.socket.triggerMessage({ type: 'Flushed' });
    await flushPromise;

    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(2);
    expect(harness.voice.state.value).toBe('listening');
  });

  it('cancels active TTS on StartOfTurn, TurnResumed, start(ptt), stop, and reset', async () => {
    const onBargeIn = vi.fn();
    const harness = createVoiceTestHarness({
      onBargeIn,
      tts: { model: 'flux-ross-en' },
    });

    const startLive = harness.voice.start('live');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const sttSocket = harness.sockets[0]!.socket;
    sttSocket.triggerOpen();
    await startLive;

    const speak1 = harness.voice.pushSpokenDelta('Speaking sentence one. Sentence two.');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));
    const ttsSocket = harness.sockets[1]!.socket;
    ttsSocket.triggerOpen();
    await vi.waitFor(() => expect(ttsSocket.sentMessages).toHaveLength(2));

    harness.audioPlayback.flush.mockClear();

    // StartOfTurn barge-in in live mode cancels TTS and fires onBargeIn
    sttSocket.triggerMessage({
      type: 'TurnInfo',
      event: 'StartOfTurn',
      transcript: 'stop talking',
      turn_index: 1,
    });

    await speak1;
    expect(harness.audioPlayback.flush).toHaveBeenCalledTimes(1);
    expect(ttsSocket.sentMessages).toContain('{"type":"Interrupt"}');
    expect(onBargeIn).toHaveBeenCalledTimes(1);
    expect(harness.voice.state.value).toBe('listening');

    // Speculative TurnResumed cancels TTS started during EagerEndOfTurn
    sttSocket.triggerMessage({
      type: 'TurnInfo',
      event: 'EagerEndOfTurn',
      transcript: 'show',
      turn_index: 2,
    });
    const speak2 = harness.voice.pushSpokenDelta('Speculative reply.', { final: true });
    await vi.waitFor(() => expect(ttsSocket.sentMessages.length).toBeGreaterThanOrEqual(5));

    sttSocket.triggerMessage({
      type: 'TurnInfo',
      event: 'TurnResumed',
      transcript: 'show all tasks',
      turn_index: 2,
    });
    await speak2;
    expect(harness.voice.state.value).toBe('listening');

    // start('ptt') cancels any active TTS immediately
    const speak3 = harness.voice.pushSpokenDelta('Reply before PTT.', { final: true });
    await vi.waitFor(() => expect(harness.voice.state.value).toBe('speaking'));
    const startPtt = harness.voice.start('ptt');
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(3));
    harness.sockets[2]!.socket.triggerOpen();
    await startPtt;
    await speak3;
    expect(harness.voice.mode.value).toBe('ptt');

    // stop() and reset() cancel active TTS cleanly
    await harness.voice.stop();
    expect(harness.voice.state.value).toBe('idle');

    // Works with externally supplied DeepgramFluxTtsController too
    const externalAudioPlayback: SidekickVoiceAudioPlayback = {
      enqueue: vi.fn(async () => {}),
      flush: vi.fn(() => {}),
      close: vi.fn(async () => {}),
    };
    let releaseExternal!: () => void;
    const externalGate = new Promise<void>((resolve) => {
      releaseExternal = resolve;
    });
    const externalTts = createDeepgramFluxTts({
      audioPlayback: externalAudioPlayback,
      audioSource: async function* () {
        yield new ArrayBuffer(4);
        await externalGate;
        yield new ArrayBuffer(4);
      },
    });
    const externalHarness = createVoiceTestHarness({ tts: externalTts });
    const extSpeak = externalHarness.voice.pushSpokenDelta('External voice.', { final: true });
    await vi.waitFor(() => expect(externalHarness.voice.state.value).toBe('speaking'));

    externalHarness.voice.reset();
    expect(externalAudioPlayback.flush).toHaveBeenCalledTimes(1);
    expect(externalHarness.voice.state.value).toBe('idle');
    releaseExternal();
    await extSpeak;
  });
});
