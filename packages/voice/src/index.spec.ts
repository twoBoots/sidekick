import { describe, expect, it } from 'vitest';
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  createBrowserAudioCapture,
  createBrowserAudioPlayback,
  createForceEndTurnMessage,
  float32ToPcm16,
  isBrowserAudioSupported,
  parseFluxMessage,
  SIDEKICK_VOICE_VERSION,
  useSidekickVoice,
} from './index.js';

describe('@twoboots/sidekick-voice barrel exports', () => {
  it('exports the package version, helpers, adapters, and composable', () => {
    expect(SIDEKICK_VOICE_VERSION).toBe('0.1.0');
    expect(SIDEKICK_CORE_VERSION).toBe('0.1.0');
    expect(typeof buildDeepgramFluxUrl).toBe('function');
    expect(typeof buildDeepgramSubprotocols).toBe('function');
    expect(typeof createForceEndTurnMessage).toBe('function');
    expect(typeof parseFluxMessage).toBe('function');
    expect(typeof float32ToPcm16).toBe('function');
    expect(typeof isBrowserAudioSupported).toBe('function');
    expect(typeof createBrowserAudioCapture).toBe('function');
    expect(typeof createBrowserAudioPlayback).toBe('function');
    expect(typeof useSidekickVoice).toBe('function');
  });
});
