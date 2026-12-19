export const SIDEKICK_VOICE_VERSION = '0.1.0';

export type {
  BuildDeepgramFluxUrlOptions,
  DeepgramFluxServerMessage,
  DeepgramFluxTurnEventType,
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
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  float32ToPcm16,
  isBrowserAudioSupported,
  type BrowserAudioCaptureOptions,
  type BrowserAudioPlayback,
  type BrowserAudioPlaybackOptions,
} from './audio.js';

export { useSidekickVoice } from './useSidekickVoice.js';
