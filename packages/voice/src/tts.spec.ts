import { describe, expect, it, vi } from 'vitest';
import {
  buildDeepgramTtsUrl,
  createCloseMessage,
  createDeepgramFluxTts,
  createFlushMessage,
  createInterruptMessage,
  createSentenceSplitter,
  createSpeakMessage,
  DEFAULT_DEEPGRAM_TTS_ENCODING,
  DEFAULT_DEEPGRAM_TTS_MODEL,
  DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE,
  DEFAULT_DEEPGRAM_TTS_URL,
  parseTtsServerMessage,
} from './tts.js';
import type {
  SidekickVoiceAudioPlayback,
  SidekickVoiceToken,
  SidekickVoiceWebSocket,
  SidekickVoiceWebSocketFactory,
} from './types.js';

interface MockTtsSocket extends SidekickVoiceWebSocket {
  readyState: number;
  sentMessages: Array<string | ArrayBuffer | ArrayBufferView>;
  closeCalls: Array<{ code?: number; reason?: string }>;
  triggerOpen(): void;
  triggerMessage(payload: unknown): void;
  triggerError(event?: unknown): void;
  triggerClose(event?: unknown): void;
}

function createTtsHarness(options?: {
  model?: string;
  speed?: number;
  expressivity?: number;
  ttsUrl?: string;
  token?: SidekickVoiceToken;
  onSpeakingChange?: (speaking: boolean) => void;
  onError?: (error: Error) => void;
}) {
  const sockets: Array<{ url: string; protocols: string[]; socket: MockTtsSocket }> = [];

  const wsFactory: SidekickVoiceWebSocketFactory = vi.fn((url: string, protocols: string[]) => {
    const socket: MockTtsSocket = {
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
      options?.token ?? { jwt: 'tts-ephemeral-jwt', expiresAt: 1_800_000_000 },
  );

  const tts = createDeepgramFluxTts({
    getToken,
    model: options?.model,
    speed: options?.speed,
    expressivity: options?.expressivity,
    ttsUrl: options?.ttsUrl,
    wsFactory,
    audioPlayback,
    onSpeakingChange: options?.onSpeakingChange,
    onError: options?.onError,
  });

  return {
    tts,
    sockets,
    wsFactory,
    audioPlayback,
    getToken,
  };
}

describe('Deepgram Flux TTS protocol helpers', () => {
  describe('buildDeepgramTtsUrl', () => {
    it('builds default speak.v2 URL with flux-ross-en, linear16, and 24000 Hz', () => {
      const url = new URL(buildDeepgramTtsUrl());

      expect(url.origin + url.pathname).toBe(DEFAULT_DEEPGRAM_TTS_URL);
      expect(url.searchParams.get('model')).toBe(DEFAULT_DEEPGRAM_TTS_MODEL);
      expect(url.searchParams.get('encoding')).toBe(DEFAULT_DEEPGRAM_TTS_ENCODING);
      expect(url.searchParams.get('sample_rate')).toBe(String(DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE));
      expect(url.searchParams.has('speed')).toBe(false);
      expect(url.searchParams.has('expressivity')).toBe(false);
    });

    it('supports flux-sharon-en, speed, expressivity, and strips forbidden token params', () => {
      const url = new URL(
        buildDeepgramTtsUrl({
          baseUrl:
            'https://tts.example.com/v2/speak?token=bad&jwt=bad2&access_token=bad3&Authorization=bad4&keep=1'.replace(
              'https://',
              'wss://',
            ),
          model: 'flux-sharon-en',
          encoding: 'linear16',
          sampleRate: 24000,
          speed: 1.25,
          expressivity: 2,
        }),
      );

      expect(url.origin + url.pathname).toBe('wss://tts.example.com/v2/speak');
      expect(url.searchParams.get('model')).toBe('flux-sharon-en');
      expect(url.searchParams.get('speed')).toBe('1.25');
      expect(url.searchParams.get('expressivity')).toBe('2');
      expect(url.searchParams.get('keep')).toBe('1');
      expect(url.searchParams.has('token')).toBe(false);
      expect(url.searchParams.has('jwt')).toBe(false);
      expect(url.searchParams.has('access_token')).toBe(false);
      expect(url.searchParams.has('Authorization')).toBe(false);
    });

    it('validates model, sampleRate, speed, and expressivity bounds', () => {
      expect(() => buildDeepgramTtsUrl({ model: '   ' })).toThrow();
      expect(() => buildDeepgramTtsUrl({ sampleRate: 0 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ sampleRate: -16000 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ speed: 0.49 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ speed: 1.51 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ speed: Number.NaN })).toThrow();
      expect(() => buildDeepgramTtsUrl({ expressivity: -3 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ expressivity: 3 })).toThrow();
      expect(() => buildDeepgramTtsUrl({ expressivity: 0.5 })).toThrow();
    });
  });

  describe('control messages & parseTtsServerMessage', () => {
    it('creates Speak, Flush, Interrupt, and Close JSON messages', () => {
      expect(JSON.parse(createSpeakMessage('Hello world.'))).toEqual({
        type: 'Speak',
        text: 'Hello world.',
      });
      expect(JSON.parse(createFlushMessage())).toEqual({ type: 'Flush' });
      expect(JSON.parse(createInterruptMessage())).toEqual({ type: 'Interrupt' });
      expect(JSON.parse(createCloseMessage())).toEqual({ type: 'Close' });
    });

    it('parses speak.v2 server messages and ignores invalid inputs', () => {
      expect(
        parseTtsServerMessage(JSON.stringify({ type: 'SpeechStarted', sequence_id: 1 })),
      ).toEqual({
        type: 'SpeechStarted',
        sequence_id: 1,
      });

      expect(
        parseTtsServerMessage(
          JSON.stringify({
            type: 'SpeechMetadata',
            model_name: 'flux-ross-en',
            model_uuid: 'uuid-1',
            sample_rate: 24000,
            encoding: 'linear16',
            sequence_id: 2,
          }),
        ),
      ).toEqual({
        type: 'SpeechMetadata',
        model_name: 'flux-ross-en',
        model_uuid: 'uuid-1',
        sample_rate: 24000,
        encoding: 'linear16',
        sequence_id: 2,
      });

      expect(parseTtsServerMessage(JSON.stringify({ type: 'Flushed', sequence_id: 3 }))).toEqual({
        type: 'Flushed',
        sequence_id: 3,
      });

      expect(parseTtsServerMessage(JSON.stringify({ type: 'Cleared', sequence_id: 4 }))).toEqual({
        type: 'Cleared',
        sequence_id: 4,
      });

      expect(
        parseTtsServerMessage(
          JSON.stringify({
            type: 'Warning',
            code: 'SLOW_READ',
            description: 'Buffer low',
            warn_code: 'W1',
            warn_msg: 'Low',
          }),
        ),
      ).toMatchObject({
        type: 'Warning',
        code: 'SLOW_READ',
        description: 'Buffer low',
      });

      expect(
        parseTtsServerMessage(
          JSON.stringify({
            type: 'Error',
            code: 'INVALID_TEXT',
            description: 'Empty text',
          }),
        ),
      ).toMatchObject({
        type: 'Error',
        code: 'INVALID_TEXT',
        description: 'Empty text',
      });

      expect(parseTtsServerMessage(JSON.stringify({ type: 'FutureTts', ok: true }))).toEqual({
        type: 'Unknown',
        rawType: 'FutureTts',
        payload: { type: 'FutureTts', ok: true },
      });

      expect(parseTtsServerMessage(null)).toBeNull();
      expect(parseTtsServerMessage(new ArrayBuffer(4))).toBeNull();
      expect(parseTtsServerMessage('')).toBeNull();
      expect(parseTtsServerMessage('   ')).toBeNull();
      expect(parseTtsServerMessage('{bad-json')).toBeNull();
      expect(parseTtsServerMessage('[1,2]')).toBeNull();
    });
  });

  describe('createSentenceSplitter', () => {
    it('emits sentences on punctuation+whitespace and newlines', () => {
      const splitter = createSentenceSplitter();

      expect(splitter.push('')).toEqual([]);
      expect(splitter.push('Version 1.')).toEqual([]);
      expect(splitter.push('0 is ready. Second')).toEqual(['Version 1.0 is ready.']);
      expect(splitter.push(' sentence!\nThird line\r\n  \nFourth')).toEqual([
        'Second sentence!',
        'Third line',
      ]);
      expect(splitter.flush()).toBe('Fourth');
      expect(splitter.flush()).toBeNull();
    });

    it('clears buffered text on reset()', () => {
      const splitter = createSentenceSplitter();
      expect(splitter.push('Incomplete phrase')).toEqual([]);
      splitter.reset();
      expect(splitter.flush()).toBeNull();
    });
  });
});

describe('createDeepgramFluxTts', () => {
  it('requires either getToken or audioSource', () => {
    expect(() => createDeepgramFluxTts({})).toThrow(
      'Deepgram Flux TTS requires either getToken or audioSource.',
    );
  });

  it('streams spoken deltas sentence-by-sentence before final:true', async () => {
    const speakingStates: boolean[] = [];
    const harness = createTtsHarness({
      model: 'flux-ross-en',
      speed: 1.1,
      expressivity: 1,
      onSpeakingChange: (speaking) => speakingStates.push(speaking),
    });

    // Incomplete first phrase: no socket opened yet
    await harness.tts.pushDelta('First sentence');
    expect(harness.sockets).toHaveLength(0);
    expect(harness.tts.isSpeaking.value).toBe(false);

    // Completing sentence 1 while sentence 2 is still partial immediately starts synthesis
    const firstTurn = harness.tts.pushDelta(' is ready. Second sentence is ');
    await vi.waitFor(() => {
      expect(harness.sockets).toHaveLength(1);
    });

    const { url, protocols, socket } = harness.sockets[0]!;
    const parsedUrl = new URL(url);
    expect(parsedUrl.origin + parsedUrl.pathname).toBe(DEFAULT_DEEPGRAM_TTS_URL);
    expect(parsedUrl.searchParams.get('model')).toBe('flux-ross-en');
    expect(parsedUrl.searchParams.get('speed')).toBe('1.1');
    expect(parsedUrl.searchParams.get('expressivity')).toBe('1');
    expect(protocols).toEqual(['token', 'tts-ephemeral-jwt']);
    expect(harness.tts.isSpeaking.value).toBe(true);

    socket.triggerOpen();
    await vi.waitFor(() => {
      expect(socket.sentMessages).toEqual([
        createSpeakMessage('First sentence is ready.'),
        createFlushMessage(),
      ]);
    });

    const chunk1 = new ArrayBuffer(12);
    const subview = new Uint8Array(new ArrayBuffer(16), 4, 8);
    subview.fill(7);
    const blobChunk = new Blob([new Uint8Array([1, 2, 3, 4])]);

    socket.triggerMessage({ type: 'SpeechStarted', sequence_id: 1 });
    socket.triggerMessage(chunk1);
    socket.triggerMessage(subview);
    socket.triggerMessage(blobChunk);
    socket.triggerMessage({ type: 'Flushed', sequence_id: 1 });

    await firstTurn;
    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(3);
    expect(harness.audioPlayback.enqueuedChunks[0]).toBe(chunk1);
    expect(harness.audioPlayback.enqueuedChunks[1]?.byteLength).toBe(8);
    expect(harness.audioPlayback.enqueuedChunks[2]?.byteLength).toBe(4);
    expect(harness.tts.isSpeaking.value).toBe(false);

    // Flush trailing incomplete sentence 2
    const flushPromise = harness.tts.flush();
    await vi.waitFor(() => {
      expect(socket.sentMessages).toHaveLength(4);
    });
    expect(socket.sentMessages.slice(2)).toEqual([
      createSpeakMessage('Second sentence is'),
      createFlushMessage(),
    ]);

    socket.triggerMessage(new ArrayBuffer(6));
    socket.triggerMessage({ type: 'Flushed', sequence_id: 2 });
    await flushPromise;

    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(4);
    expect(speakingStates).toEqual([true, false, true, false]);
  });

  it('switches model between turns and opens a new speak.v2 socket', async () => {
    const harness = createTtsHarness({ model: 'flux-ross-en' });

    const turn1 = harness.tts.pushDelta('Hello from Ross.', { final: true });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const socket1 = harness.sockets[0]!.socket;
    socket1.triggerOpen();
    await vi.waitFor(() => expect(socket1.sentMessages).toHaveLength(2));
    socket1.triggerMessage(new ArrayBuffer(8));
    socket1.triggerMessage({ type: 'Flushed' });
    await turn1;

    // Switch voice model between turns
    harness.tts.setModel('flux-sharon-en');
    expect(harness.tts.model.value).toBe('flux-sharon-en');
    expect(socket1.sentMessages).toContain(createCloseMessage());
    expect(socket1.closeCalls).toHaveLength(1);

    const turn2 = harness.tts.pushDelta('Hello from Sharon.', { final: true });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));
    const { url: url2, socket: socket2 } = harness.sockets[1]!;
    expect(new URL(url2).searchParams.get('model')).toBe('flux-sharon-en');
    socket2.triggerOpen();
    await vi.waitFor(() => expect(socket2.sentMessages).toHaveLength(2));
    expect(socket2.sentMessages[0]).toBe(createSpeakMessage('Hello from Sharon.'));
    socket2.triggerMessage({ type: 'Flushed' });
    await turn2;

    // Inline per-delta model override also switches socket
    const turn3 = harness.tts.pushDelta('Back to Ross.', { final: true, model: 'flux-ross-en' });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(3));
    expect(new URL(harness.sockets[2]!.url).searchParams.get('model')).toBe('flux-ross-en');
    expect(socket2.closeCalls).toHaveLength(1);
    harness.sockets[2]!.socket.triggerOpen();
    await vi.waitFor(() => expect(harness.sockets[2]!.socket.sentMessages).toHaveLength(2));
    harness.sockets[2]!.socket.triggerMessage({ type: 'Flushed' });
    await turn3;
  });

  it('cancels on barge-in: flushes playback, sends Interrupt, and drops queued text', async () => {
    const harness = createTtsHarness();

    const speakPromise = harness.tts.pushDelta('First sentence. Second sentence. Partial', {
      final: false,
    });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    const socket = harness.sockets[0]!.socket;
    socket.triggerOpen();

    await vi.waitFor(() => {
      expect(socket.sentMessages).toEqual([
        createSpeakMessage('First sentence.'),
        createFlushMessage(),
      ]);
    });

    harness.tts.cancel();
    await speakPromise;

    expect(harness.audioPlayback.flush).toHaveBeenCalledTimes(1);
    expect(socket.sentMessages).toContain(createInterruptMessage());
    expect(harness.tts.isSpeaking.value).toBe(false);

    // Late binary frame from cancelled sentence must be ignored
    socket.triggerMessage(new ArrayBuffer(32));
    expect(harness.audioPlayback.enqueuedChunks).toHaveLength(0);

    // Buffered 'Partial' was reset on cancel
    await harness.tts.flush();
    expect(
      socket.sentMessages.filter((m) => typeof m === 'string' && m.includes('Partial')),
    ).toEqual([]);
  });

  it('supports optional host-supplied audioSource and AbortSignal cancellation', async () => {
    const contexts: Array<{ model: string; speed?: number; expressivity?: number }> = [];
    let observedSignal!: AbortSignal;
    let releaseYield!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseYield = resolve;
    });

    const audioSource = vi.fn(async function* (
      _sentence: string,
      context: { model: string; speed?: number; expressivity?: number; signal: AbortSignal },
    ) {
      contexts.push({
        model: context.model,
        speed: context.speed,
        expressivity: context.expressivity,
      });
      observedSignal = context.signal;
      yield new ArrayBuffer(10);
      await gate;
      yield new ArrayBuffer(20);
    });

    const enqueued: ArrayBuffer[] = [];
    const audioPlayback: SidekickVoiceAudioPlayback = {
      enqueue: vi.fn(async (chunk) => {
        enqueued.push(chunk);
      }),
      flush: vi.fn(() => {}),
      close: vi.fn(async () => {}),
    };

    const tts = createDeepgramFluxTts({
      model: 'flux-sharon-en',
      speed: 0.9,
      expressivity: -1,
      audioSource,
      audioPlayback,
    });

    const promise = tts.pushDelta('Sentence one. Sentence two.', { final: true });
    await vi.waitFor(() => expect(enqueued).toHaveLength(1));

    expect(contexts).toEqual([{ model: 'flux-sharon-en', speed: 0.9, expressivity: -1 }]);
    expect(observedSignal.aborted).toBe(false);

    tts.cancel();
    expect(observedSignal.aborted).toBe(true);
    expect(audioPlayback.flush).toHaveBeenCalledTimes(1);

    releaseYield();
    await promise;
    expect(enqueued).toHaveLength(1);
    expect(audioSource).toHaveBeenCalledTimes(1);

    await tts.close();
  });

  it('reports token, WebSocket, and server errors via onError and recovers', async () => {
    const onError = vi.fn();
    const harness = createTtsHarness({ onError });
    harness.getToken.mockRejectedValueOnce(new Error('Token service unavailable'));

    await harness.tts.pushDelta('Hello.', { final: true });
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Token service unavailable' }),
    );
    expect(harness.tts.isSpeaking.value).toBe(false);

    // Server Error message triggers onError and drops socket
    const p2 = harness.tts.pushDelta('Retry.', { final: true });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(1));
    harness.sockets[0]!.socket.triggerOpen();
    await vi.waitFor(() => expect(harness.sockets[0]!.socket.sentMessages).toHaveLength(2));
    harness.sockets[0]!.socket.triggerMessage({
      type: 'Error',
      code: 'BAD_TTS',
      description: 'Unsupported voice',
    });
    await p2;
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Unsupported voice' }));

    // Unexpected close triggers onError and close() prevents subsequent pushes
    const p3 = harness.tts.pushDelta('Third.', { final: true });
    await vi.waitFor(() => expect(harness.sockets).toHaveLength(2));
    harness.sockets[1]!.socket.triggerOpen();
    await vi.waitFor(() => expect(harness.sockets[1]!.socket.sentMessages).toHaveLength(2));
    harness.sockets[1]!.socket.triggerClose();
    await p3;
    expect(onError).toHaveBeenCalledTimes(3);

    await harness.tts.close();
    await harness.tts.pushDelta('Ignored after close.', { final: true });
    await harness.tts.flush();
    expect(harness.sockets).toHaveLength(2);
  });
});
