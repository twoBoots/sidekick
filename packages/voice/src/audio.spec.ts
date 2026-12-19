import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  float32ToPcm16,
  isBrowserAudioSupported,
} from './audio.js';

interface MockSourceNode {
  buffer: AudioBuffer | null;
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

function createAudioTestDoubles() {
  const track1 = { stop: vi.fn() };
  const track2 = { stop: vi.fn() };
  const stream = {
    getTracks: vi.fn(() => [track1, track2]),
  } as unknown as MediaStream;

  const mediaSourceNode = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };

  const processorNode = {
    onaudioprocess: null as
      | ((event: { inputBuffer: { getChannelData: (c: number) => Float32Array } }) => void)
      | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
  };

  const createdSources: MockSourceNode[] = [];

  class MockAudioContext {
    state: AudioContextState = 'suspended';
    currentTime = 1.5;
    sampleRate = 16000;
    destination = {} as AudioDestinationNode;

    resume = vi.fn(async () => {
      this.state = 'running';
    });

    close = vi.fn(async () => {
      this.state = 'closed';
    });

    createMediaStreamSource = vi.fn(() => mediaSourceNode);
    createScriptProcessor = vi.fn(() => processorNode);

    createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
      const channelData = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => channelData,
      } as unknown as AudioBuffer;
    });

    createBufferSource = vi.fn(() => {
      const node: MockSourceNode = {
        buffer: null,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdSources.push(node);
      return node as unknown as AudioBufferSourceNode;
    });
  }

  const getUserMedia = vi.fn(async () => stream);

  return {
    track1,
    track2,
    stream,
    mediaSourceNode,
    processorNode,
    createdSources,
    MockAudioContext,
    getUserMedia,
  };
}

describe('audio helpers and browser adapters', () => {
  const originalNavigator = globalThis.navigator;
  const originalAudioContext = globalThis.AudioContext;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'AudioContext', {
      value: originalAudioContext,
      configurable: true,
    });
  });

  describe('float32ToPcm16', () => {
    it('clamps samples to [-1, 1] and converts Float32Array to Int16 PCM ArrayBuffer', () => {
      const input = new Float32Array([-2, -1, 0, 0.5, 1, 2, Number.NaN]);
      const buffer = float32ToPcm16(input);
      const view = new Int16Array(buffer);

      expect(view.length).toBe(7);
      expect(view[0]).toBe(-32768);
      expect(view[1]).toBe(-32768);
      expect(view[2]).toBe(0);
      expect(view[3]).toBe(Math.round(0.5 * 0x7fff));
      expect(view[4]).toBe(32767);
      expect(view[5]).toBe(32767);
      expect(view[6]).toBe(0);
    });
  });

  describe('SSR safety', () => {
    it('reports unsupported and guards capture/playback cleanly when browser APIs are absent', async () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: undefined,
        configurable: true,
      });
      Object.defineProperty(globalThis, 'AudioContext', {
        value: undefined,
        configurable: true,
      });

      expect(isBrowserAudioSupported()).toBe(false);

      const capture = createBrowserAudioCapture();
      await expect(capture.start(() => {})).rejects.toThrow(/not supported/i);
      await expect(capture.stop()).resolves.toBeUndefined();

      const playback = createBrowserAudioPlayback();
      expect(() => playback.flush()).not.toThrow();
      await expect(playback.close()).resolves.toBeUndefined();
      await expect(createBrowserAudioPlayback().enqueue(new ArrayBuffer(4))).rejects.toThrow(
        /not supported/i,
      );
    });
  });

  describe('createBrowserAudioCapture', () => {
    it('captures audio frames as PCM16 and deterministically stops tracks and closes AudioContext', async () => {
      const doubles = createAudioTestDoubles();
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          mediaDevices: {
            getUserMedia: doubles.getUserMedia,
          },
        },
        configurable: true,
      });
      Object.defineProperty(globalThis, 'AudioContext', {
        value: doubles.MockAudioContext,
        configurable: true,
      });

      expect(isBrowserAudioSupported()).toBe(true);

      const chunks: ArrayBuffer[] = [];
      const capture = createBrowserAudioCapture({ sampleRate: 16000 });
      await capture.start((pcm) => {
        chunks.push(pcm);
      });

      expect(doubles.getUserMedia).toHaveBeenCalledTimes(1);
      expect(doubles.mediaSourceNode.connect).toHaveBeenCalledWith(doubles.processorNode);
      expect(doubles.processorNode.connect).toHaveBeenCalledTimes(1);

      doubles.processorNode.onaudioprocess?.({
        inputBuffer: {
          getChannelData: () => new Float32Array([0.5, -0.5]),
        },
      });

      expect(chunks).toHaveLength(1);
      expect(Array.from(new Int16Array(chunks[0]!))).toEqual([
        Math.round(0.5 * 0x7fff),
        Math.round(-0.5 * 0x8000),
      ]);

      await capture.stop();
      await capture.stop();

      expect(doubles.track1.stop).toHaveBeenCalledTimes(1);
      expect(doubles.track2.stop).toHaveBeenCalledTimes(1);
      expect(doubles.mediaSourceNode.disconnect).toHaveBeenCalledTimes(1);
      expect(doubles.processorNode.disconnect).toHaveBeenCalledTimes(1);
    });

    it('stops resolved MediaStreamTracks if stop() is called while getUserMedia is pending', async () => {
      const doubles = createAudioTestDoubles();
      let resolveStream!: (stream: MediaStream) => void;
      const pendingGetUserMedia = vi.fn(
        () =>
          new Promise<MediaStream>((resolve) => {
            resolveStream = resolve;
          }),
      );

      Object.defineProperty(globalThis, 'navigator', {
        value: {
          mediaDevices: {
            getUserMedia: pendingGetUserMedia,
          },
        },
        configurable: true,
      });
      Object.defineProperty(globalThis, 'AudioContext', {
        value: doubles.MockAudioContext,
        configurable: true,
      });

      const capture = createBrowserAudioCapture();
      const startPromise = capture.start(() => {});
      await vi.waitFor(() => expect(pendingGetUserMedia).toHaveBeenCalledTimes(1));
      await capture.stop();
      resolveStream(doubles.stream);
      await startPromise;

      expect(doubles.track1.stop).toHaveBeenCalledTimes(1);
      expect(doubles.track2.stop).toHaveBeenCalledTimes(1);
    });
  });

  describe('createBrowserAudioPlayback', () => {
    it('queues consecutive PCM16 chunks and flushes active sources immediately', async () => {
      const doubles = createAudioTestDoubles();
      Object.defineProperty(globalThis, 'AudioContext', {
        value: doubles.MockAudioContext,
        configurable: true,
      });

      const playback = createBrowserAudioPlayback({ sampleRate: 16000 });
      const pcmChunk1 = float32ToPcm16(new Float32Array(1600)); // 0.1s at 16kHz
      const pcmChunk2 = float32ToPcm16(new Float32Array(3200)); // 0.2s at 16kHz

      await playback.enqueue(pcmChunk1);
      await playback.enqueue(pcmChunk2);

      expect(doubles.createdSources).toHaveLength(2);
      expect(doubles.createdSources[0]!.start).toHaveBeenCalledWith(1.5);
      expect(doubles.createdSources[1]!.start).toHaveBeenCalledWith(1.6);

      // Flush stops & disconnects all active sources and resets the playback cursor
      playback.flush();
      expect(doubles.createdSources[0]!.stop).toHaveBeenCalledTimes(1);
      expect(doubles.createdSources[0]!.disconnect).toHaveBeenCalledTimes(1);
      expect(doubles.createdSources[1]!.stop).toHaveBeenCalledTimes(1);
      expect(doubles.createdSources[1]!.disconnect).toHaveBeenCalledTimes(1);

      // Next enqueue starts back at currentTime rather than stale cursor
      await playback.enqueue(pcmChunk1);
      expect(doubles.createdSources[2]!.start).toHaveBeenCalledWith(1.5);

      await playback.close();
      expect(doubles.createdSources[2]!.stop).toHaveBeenCalledTimes(1);
    });

    it('accepts pre-decoded AudioBuffer instances and ignores empty PCM chunks', async () => {
      const doubles = createAudioTestDoubles();
      Object.defineProperty(globalThis, 'AudioContext', {
        value: doubles.MockAudioContext,
        configurable: true,
      });

      const playback = createBrowserAudioPlayback();
      await playback.enqueue(new ArrayBuffer(1));
      expect(doubles.createdSources).toHaveLength(0);

      const customBuffer = {
        duration: 0.25,
        getChannelData: () => new Float32Array(4),
      } as unknown as AudioBuffer;

      await playback.enqueue(customBuffer);
      expect(doubles.createdSources).toHaveLength(1);
      expect(doubles.createdSources[0]!.buffer).toBe(customBuffer);

      await playback.close();
      // Enqueue after close is a safe no-op
      await playback.enqueue(customBuffer);
      expect(doubles.createdSources).toHaveLength(1);
    });
  });
});
