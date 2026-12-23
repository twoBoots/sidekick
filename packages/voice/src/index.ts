export const SIDEKICK_VOICE_VERSION = '0.5.0';

export type {
  BuildDeepgramFluxUrlOptions,
  BuildDeepgramTtsUrlOptions,
  DeepgramFluxSentenceSplitter,
  DeepgramFluxServerMessage,
  DeepgramFluxTtsAudioSource,
  DeepgramFluxTtsAudioSourceContext,
  DeepgramFluxTtsController,
  DeepgramFluxTtsOptions,
  DeepgramFluxTtsPushOptions,
  DeepgramFluxTurnEventType,
  DeepgramTtsServerMessage,
  SidekickVoiceAudioCapture,
  SidekickVoiceAudioPlayback,
  SidekickVoiceController,
  SidekickVoiceMode,
  SidekickVoiceState,
  SidekickVoiceToken,
  SidekickVoiceTranscriptContext,
  SidekickVoiceWebSocket,
  SidekickVoiceWebSocketFactory,
  UseSidekickVoiceOptions,
} from './types.js';

export {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  createForceEndTurnMessage,
  DEFAULT_DEEPGRAM_FLUX_ENCODING,
  DEFAULT_DEEPGRAM_FLUX_MODEL,
  DEFAULT_DEEPGRAM_FLUX_SAMPLE_RATE,
  DEFAULT_DEEPGRAM_FLUX_URL,
  DEFAULT_LIVE_EAGER_EOT_THRESHOLD,
  DEFAULT_LIVE_EOT_THRESHOLD,
  parseFluxMessage,
} from './flux.js';

export {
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

export {
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  float32ToPcm16,
  isBrowserAudioSupported,
  type BrowserAudioCaptureOptions,
  type BrowserAudioPlayback,
  type BrowserAudioPlaybackOptions,
} from './audio.js';

export { useSidekickVoice } from './useSidekickVoice.js';
