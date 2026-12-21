import { describe, expect, it } from 'vitest';
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  buildDeepgramTtsUrl,
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  createCloseMessage,
  createDeepgramFluxTts,
  createFlushMessage,
  createForceEndTurnMessage,
  createInterruptMessage,
  createSentenceSplitter,
  createSpeakMessage,
  DEFAULT_DEEPGRAM_TTS_ENCODING,
  DEFAULT_DEEPGRAM_TTS_MODEL,
  DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE,
  DEFAULT_DEEPGRAM_TTS_URL,
  float32ToPcm16,
  isBrowserAudioSupported,
  parseFluxMessage,
  parseTtsServerMessage,
  SIDEKICK_VOICE_VERSION,
  useSidekickVoice,
} from './index.js';

describe('@twoboots/sidekick-voice barrel exports', () => {
  it('exports the package version, helpers, adapters, and composable', () => {
    expect(SIDEKICK_VOICE_VERSION).toBe('0.3.0');
    expect(SIDEKICK_CORE_VERSION).toBe('0.3.0');
    expect(typeof buildDeepgramFluxUrl).toBe('function');
    expect(typeof buildDeepgramSubprotocols).toBe('function');
    expect(typeof createForceEndTurnMessage).toBe('function');
    expect(typeof parseFluxMessage).toBe('function');
    expect(DEFAULT_DEEPGRAM_TTS_URL).toBe('wss://api.deepgram.com/v2/speak');
    expect(DEFAULT_DEEPGRAM_TTS_MODEL).toBe('flux-ross-en');
    expect(DEFAULT_DEEPGRAM_TTS_ENCODING).toBe('linear16');
    expect(DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE).toBe(24000);
    expect(typeof buildDeepgramTtsUrl).toBe('function');
    expect(typeof createSpeakMessage).toBe('function');
    expect(typeof createFlushMessage).toBe('function');
    expect(typeof createInterruptMessage).toBe('function');
    expect(typeof createCloseMessage).toBe('function');
    expect(typeof parseTtsServerMessage).toBe('function');
    expect(typeof createSentenceSplitter).toBe('function');
    expect(typeof createDeepgramFluxTts).toBe('function');
    expect(typeof float32ToPcm16).toBe('function');
    expect(typeof isBrowserAudioSupported).toBe('function');
    expect(typeof createBrowserAudioCapture).toBe('function');
    expect(typeof createBrowserAudioPlayback).toBe('function');
    expect(typeof useSidekickVoice).toBe('function');
  });
});
