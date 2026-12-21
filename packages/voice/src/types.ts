import type { SidekickMode } from '@twoboots/sidekick-core';
import type { ComputedRef, Ref, ShallowRef } from 'vue';

/**
 * Supported voice capture modes for `useSidekickVoice`.
 */
export type SidekickVoiceMode = 'ptt' | 'live';

/**
 * Explicit finite state machine states for `useSidekickVoice`.
 */
export type SidekickVoiceState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'error';

/**
 * Short-lived ephemeral JWT payload minted by the host backend for direct browser-to-Deepgram WebSockets.
 */
export interface SidekickVoiceToken {
  readonly jwt: string;
  readonly expiresAt?: string | number;
}

/**
 * Deepgram Flux turn lifecycle event discriminator within `TurnInfo` messages.
 */
export type DeepgramFluxTurnEventType =
  | 'StartOfTurn'
  | 'Update'
  | 'EagerEndOfTurn'
  | 'TurnResumed'
  | 'EndOfTurn';

/**
 * Discriminated union of parsed Deepgram Flux WebSocket server messages.
 */
export type DeepgramFluxServerMessage =
  | {
      readonly type: 'Connected';
      readonly request_id?: string;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'TurnInfo';
      readonly event: DeepgramFluxTurnEventType;
      readonly transcript: string;
      readonly turn_index?: number;
      readonly end_of_turn_confidence?: number;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Error';
      readonly code?: string;
      readonly description?: string;
      readonly message?: string;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Unknown';
      readonly rawType?: string;
      readonly payload: Record<string, unknown>;
    };

/**
 * Contextual metadata passed to `onTranscript` when Flux emits an eager or final turn transcript.
 */
export interface SidekickVoiceTranscriptContext {
  readonly mode: SidekickMode;
  readonly eager: boolean;
  readonly turnIndex?: number;
  readonly signal: AbortSignal;
}

/**
 * Minimal WebSocket contract used by `useSidekickVoice` so browser WebSockets and test doubles are interchangeable.
 */
export interface SidekickVoiceWebSocket {
  readonly readyState: number;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
}

/**
 * Factory function creating a WebSocket connection with Deepgram authentication subprotocols.
 */
export type SidekickVoiceWebSocketFactory = (
  url: string,
  protocols: string[],
) => SidekickVoiceWebSocket;

/**
 * Audio capture adapter interface delivering PCM16 frames from a microphone stream.
 */
export interface SidekickVoiceAudioCapture {
  start(onChunk: (pcm16: ArrayBuffer) => void): Promise<void>;
  stop(): Promise<void> | void;
}

/**
 * Streaming audio playback queue interface supporting instant barge-in flush.
 */
export interface SidekickVoiceAudioPlayback {
  enqueue(chunk: ArrayBuffer): Promise<void> | void;
  flush(): void;
  close(): Promise<void> | void;
}

/**
 * Options accepted by `buildDeepgramFluxUrl`.
 */
export interface BuildDeepgramFluxUrlOptions {
  readonly mode: SidekickVoiceMode;
  readonly baseUrl?: string;
  readonly model?: string;
  readonly encoding?: string;
  readonly sampleRate?: number;
  readonly eotThreshold?: number;
  readonly eagerEotThreshold?: number;
  readonly eotTimeoutMs?: number;
}

/**
 * Options accepted by `buildDeepgramTtsUrl`.
 */
export interface BuildDeepgramTtsUrlOptions {
  readonly model?: string;
  readonly baseUrl?: string;
  readonly encoding?: string;
  readonly sampleRate?: number;
  readonly speed?: number;
  readonly expressivity?: number;
}

/**
 * Discriminated union of parsed Deepgram Flux TTS (`speak.v2`) WebSocket server messages.
 */
export type DeepgramTtsServerMessage =
  | {
      readonly type: 'SpeechStarted';
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'SpeechMetadata';
      readonly model_name?: string;
      readonly model_uuid?: string;
      readonly sample_rate?: number;
      readonly encoding?: string;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Flushed';
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Cleared';
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Warning';
      readonly code?: string;
      readonly description?: string;
      readonly message?: string;
      readonly warn_code?: string;
      readonly warn_msg?: string;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Error';
      readonly code?: string;
      readonly description?: string;
      readonly message?: string;
      readonly err_code?: string;
      readonly err_msg?: string;
      readonly sequence_id?: number;
    }
  | {
      readonly type: 'Unknown';
      readonly rawType?: string;
      readonly payload: Record<string, unknown>;
    };

/**
 * Incremental sentence splitter buffering streamed `spoken` deltas into complete sentences.
 */
export interface DeepgramFluxSentenceSplitter {
  push(delta: string): string[];
  flush(): string | null;
  reset(): void;
}

/**
 * Context passed to an optional host-supplied TTS `audioSource` override.
 */
export interface DeepgramFluxTtsAudioSourceContext {
  readonly model: string;
  readonly speed?: number;
  readonly expressivity?: number;
  readonly signal: AbortSignal;
}

/**
 * Optional host-supplied TTS audio synthesis source returning PCM16 `ArrayBuffer` chunks.
 */
export type DeepgramFluxTtsAudioSource = (
  sentence: string,
  context: DeepgramFluxTtsAudioSourceContext,
) => AsyncIterable<ArrayBuffer> | Promise<AsyncIterable<ArrayBuffer>>;

/**
 * Configuration options for `createDeepgramFluxTts`.
 */
export interface DeepgramFluxTtsOptions {
  readonly getToken?: () => Promise<SidekickVoiceToken>;
  readonly model?: string;
  readonly speed?: number;
  readonly expressivity?: number;
  readonly ttsUrl?: string;
  readonly encoding?: string;
  readonly sampleRate?: number;
  readonly wsFactory?: SidekickVoiceWebSocketFactory;
  readonly audioPlayback?: SidekickVoiceAudioPlayback;
  readonly audioSource?: DeepgramFluxTtsAudioSource;
  readonly onSpeakingChange?: (speaking: boolean) => void;
  readonly onError?: (error: Error) => void;
}

/**
 * Per-delta options accepted by `pushDelta` and `pushSpokenDelta`.
 */
export interface DeepgramFluxTtsPushOptions {
  readonly final?: boolean;
  readonly model?: string;
}

/**
 * Controller returned by `createDeepgramFluxTts`.
 */
export interface DeepgramFluxTtsController {
  readonly model: Ref<string>;
  readonly isSpeaking: Ref<boolean>;
  setModel(model: string): void;
  pushDelta(delta: string, options?: DeepgramFluxTtsPushOptions): Promise<void>;
  flush(): Promise<void>;
  cancel(): void;
  close(): Promise<void>;
}

/**
 * Configuration options for `useSidekickVoice`.
 */
export interface UseSidekickVoiceOptions {
  readonly getToken: () => Promise<SidekickVoiceToken>;
  readonly onTranscript?: (
    transcript: string,
    context: SidekickVoiceTranscriptContext,
  ) => Promise<void> | void;
  readonly onBargeIn?: () => void;
  readonly onError?: (error: Error) => void;
  readonly fluxUrl?: string;
  readonly model?: string;
  readonly encoding?: string;
  readonly sampleRate?: number;
  readonly eotThreshold?: number;
  readonly eagerEotThreshold?: number;
  readonly eotTimeoutMs?: number;
  readonly wsFactory?: SidekickVoiceWebSocketFactory;
  readonly audioCapture?: SidekickVoiceAudioCapture;
  readonly audioPlayback?: SidekickVoiceAudioPlayback;
  readonly tts?: DeepgramFluxTtsOptions | DeepgramFluxTtsController;
}

/**
 * Reactive controller returned by `useSidekickVoice`.
 */
export interface SidekickVoiceController {
  readonly state: Ref<SidekickVoiceState>;
  readonly mode: Ref<SidekickVoiceMode | null>;
  readonly interimTranscript: Ref<string>;
  readonly finalTranscript: Ref<string>;
  readonly conversationHistory: ShallowRef<readonly string[]>;
  readonly lastError: ShallowRef<Error | null>;
  readonly isSupported: ComputedRef<boolean>;
  start(mode: SidekickVoiceMode): Promise<void>;
  releasePTT(): void;
  speak(chunks: AsyncIterable<ArrayBuffer> | ArrayBuffer[]): Promise<void>;
  pushSpokenDelta(delta: string, options?: DeepgramFluxTtsPushOptions): Promise<void>;
  flushSpoken(): Promise<void>;
  setTtsModel(model: string): void;
  cancelTts(): void;
  stop(): Promise<void>;
  reset(): void;
}
