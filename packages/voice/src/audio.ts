import type { SidekickVoiceAudioCapture, SidekickVoiceAudioPlayback } from './types.js';

/**
 * Configuration options for `createBrowserAudioCapture`.
 */
export interface BrowserAudioCaptureOptions {
  readonly sampleRate?: number;
  readonly channelCount?: number;
  readonly bufferSize?: number;
  readonly echoCancellation?: boolean;
  readonly noiseSuppression?: boolean;
  readonly autoGainControl?: boolean;
}

/**
 * Configuration options for `createBrowserAudioPlayback`.
 */
export interface BrowserAudioPlaybackOptions {
  readonly sampleRate?: number;
}

/**
 * Browser Web Audio playback queue extending `SidekickVoiceAudioPlayback` to also accept `AudioBuffer`.
 */
export interface BrowserAudioPlayback extends SidekickVoiceAudioPlayback {
  enqueue(chunk: ArrayBuffer | AudioBuffer): Promise<void>;
  flush(): void;
  close(): Promise<void>;
}

const DEFAULT_SAMPLE_RATE = 16000;
const DEFAULT_CHANNEL_COUNT = 1;
const DEFAULT_BUFFER_SIZE = 2048;

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof globalThis === 'undefined') {
    return undefined;
  }
  const scope = globalThis as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return scope.AudioContext ?? scope.webkitAudioContext;
}

function isAudioBufferLike(value: ArrayBuffer | AudioBuffer): value is AudioBuffer {
  return (
    typeof value === 'object' &&
    value !== null &&
    !(value instanceof ArrayBuffer) &&
    'getChannelData' in value &&
    typeof value.getChannelData === 'function'
  );
}

function stopMediaStreamTracks(stream: MediaStream | null): void {
  if (stream === null) {
    return;
  }
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped track errors during cleanup.
    }
  }
}

/**
 * Checks whether browser microphone capture and Web Audio APIs are available in the current runtime.
 */
export function isBrowserAudioSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    getAudioContextConstructor() !== undefined
  );
}

/**
 * Converts normalized `Float32Array` audio samples (clamped to `[-1, 1]`) into little-endian PCM16 bytes.
 */
export function float32ToPcm16(input: Float32Array): ArrayBuffer {
  const pcm = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const sample = input[i] ?? 0;
    const clamped = Number.isNaN(sample) ? 0 : Math.max(-1, Math.min(1, sample));
    pcm[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return pcm.buffer;
}

/**
 * Creates an SSR-safe browser microphone capture adapter producing PCM16 `ArrayBuffer` chunks.
 */
export function createBrowserAudioCapture(
  options?: BrowserAudioCaptureOptions,
): SidekickVoiceAudioCapture {
  const sampleRate = options?.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const channelCount = options?.channelCount ?? DEFAULT_CHANNEL_COUNT;
  const bufferSize = options?.bufferSize ?? DEFAULT_BUFFER_SIZE;

  let stream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let processorNode: ScriptProcessorNode | null = null;
  let sessionToken = 0;

  async function teardown(): Promise<void> {
    if (processorNode !== null) {
      processorNode.onaudioprocess = null;
      try {
        processorNode.disconnect();
      } catch {
        // Ignore disconnect errors on already torn-down nodes.
      }
      processorNode = null;
    }

    if (sourceNode !== null) {
      try {
        sourceNode.disconnect();
      } catch {
        // Ignore disconnect errors on already torn-down nodes.
      }
      sourceNode = null;
    }

    stopMediaStreamTracks(stream);
    stream = null;

    if (audioContext !== null) {
      const ctx = audioContext;
      audioContext = null;
      if (ctx.state !== 'closed') {
        await ctx.close();
      }
    }
  }

  async function stop(): Promise<void> {
    sessionToken += 1;
    await teardown();
  }

  async function start(onChunk: (pcm16: ArrayBuffer) => void): Promise<void> {
    const AudioCtx = getAudioContextConstructor();
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices?.getUserMedia !== 'function' ||
      AudioCtx === undefined
    ) {
      throw new Error('Browser audio capture is not supported in this environment.');
    }

    sessionToken += 1;
    const activeToken = sessionToken;
    await teardown();
    if (activeToken !== sessionToken) {
      return;
    }

    let acquiredStream: MediaStream | null = null;
    let acquiredContext: AudioContext | null = null;

    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount,
          sampleRate,
          echoCancellation: options?.echoCancellation ?? true,
          noiseSuppression: options?.noiseSuppression ?? true,
          autoGainControl: options?.autoGainControl ?? true,
        },
      });

      if (activeToken !== sessionToken) {
        stopMediaStreamTracks(acquiredStream);
        return;
      }

      acquiredContext = new AudioCtx({ sampleRate });
      if (acquiredContext.state === 'suspended' && typeof acquiredContext.resume === 'function') {
        await acquiredContext.resume();
      }

      if (activeToken !== sessionToken) {
        stopMediaStreamTracks(acquiredStream);
        if (acquiredContext.state !== 'closed') {
          await acquiredContext.close();
        }
        return;
      }

      const source = acquiredContext.createMediaStreamSource(acquiredStream);
      const processor = acquiredContext.createScriptProcessor(bufferSize, channelCount, 1);

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        if (activeToken !== sessionToken) {
          return;
        }
        const channelData = event.inputBuffer.getChannelData(0);
        onChunk(float32ToPcm16(channelData));
      };

      source.connect(processor);
      processor.connect(acquiredContext.destination);

      stream = acquiredStream;
      audioContext = acquiredContext;
      sourceNode = source;
      processorNode = processor;
    } catch (error) {
      stopMediaStreamTracks(acquiredStream);
      if (acquiredContext !== null && acquiredContext.state !== 'closed') {
        await acquiredContext.close();
      }
      throw error;
    }
  }

  return {
    start,
    stop,
  };
}

/**
 * Creates an SSR-safe Web Audio streaming playback queue with instant `flush()` support for barge-in.
 */
export function createBrowserAudioPlayback(
  options?: BrowserAudioPlaybackOptions,
): BrowserAudioPlayback {
  const activeSources = new Set<AudioBufferSourceNode>();
  let audioContext: AudioContext | null = null;
  let nextPlayTime = 0;
  let closed = false;

  function ensureAudioContext(): AudioContext {
    if (audioContext !== null) {
      return audioContext;
    }
    const AudioCtx = getAudioContextConstructor();
    if (AudioCtx === undefined) {
      throw new Error('Web Audio playback is not supported in this environment.');
    }
    audioContext = new AudioCtx(
      options?.sampleRate !== undefined ? { sampleRate: options.sampleRate } : undefined,
    );
    return audioContext;
  }

  function decodePcm16ToAudioBuffer(ctx: AudioContext, pcm16: ArrayBuffer): AudioBuffer | null {
    const sampleCount = Math.floor(pcm16.byteLength / 2);
    if (sampleCount === 0) {
      return null;
    }

    const int16 = new Int16Array(pcm16, 0, sampleCount);
    const targetSampleRate = options?.sampleRate ?? ctx.sampleRate;
    const buffer = ctx.createBuffer(1, sampleCount, targetSampleRate);
    const channelData = buffer.getChannelData(0);

    for (let i = 0; i < sampleCount; i += 1) {
      const sample = int16[i] ?? 0;
      channelData[i] = sample < 0 ? sample / 0x8000 : sample / 0x7fff;
    }

    return buffer;
  }

  async function enqueue(chunk: ArrayBuffer | AudioBuffer): Promise<void> {
    if (closed) {
      return;
    }

    const ctx = ensureAudioContext();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      await ctx.resume();
    }

    if (closed) {
      return;
    }

    const audioBuffer = isAudioBufferLike(chunk) ? chunk : decodePcm16ToAudioBuffer(ctx, chunk);
    if (audioBuffer === null) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime, nextPlayTime);
    nextPlayTime = startTime + audioBuffer.duration;

    activeSources.add(source);
    source.onended = () => {
      activeSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors on ended nodes.
      }
    };

    source.start(startTime);
  }

  function flush(): void {
    for (const source of activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Ignore errors if the source already stopped.
      }
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors on stopped nodes.
      }
    }
    activeSources.clear();
    nextPlayTime = 0;
  }

  async function close(): Promise<void> {
    flush();
    closed = true;

    if (audioContext !== null) {
      const ctx = audioContext;
      audioContext = null;
      if (ctx.state !== 'closed') {
        await ctx.close();
      }
    }
  }

  return {
    enqueue,
    flush,
    close,
  };
}
