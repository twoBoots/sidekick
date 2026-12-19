import { describe, expect, it } from 'vitest';
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import { SIDEKICK_VOICE_VERSION } from './index.js';

describe('@twoboots/sidekick-voice smoke', () => {
  it('exports the package version and resolves @twoboots/sidekick-core', () => {
    expect(SIDEKICK_VOICE_VERSION).toBe('0.1.0');
    expect(SIDEKICK_CORE_VERSION).toBe('0.1.0');
  });
});
