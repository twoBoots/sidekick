import { render } from '@testing-library/vue';
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import {
  applyA2UIMessageToSurfaces,
  createSidekick,
  mirrorToolToWebMCP,
  provideSidekick,
  resolveNodeProps,
  sanitizeProps,
  SIDEKICK_INJECTION_KEY,
  SIDEKICK_VUE_VERSION,
  SidekickSurface,
  useSidekick,
  useSidekickClient,
  useSidekickContext,
  useSidekickHotkey,
  useSidekickTool,
  useSidekickToolRegistry,
} from './index.js';

describe('@twoboots/sidekick-vue barrel exports', () => {
  it('exports version, composables, surface helpers, and SidekickSurface component', () => {
    expect(SIDEKICK_VUE_VERSION).toBe('0.2.0');
    expect(SIDEKICK_CORE_VERSION).toBe('0.2.0');
    expect(SIDEKICK_INJECTION_KEY).toBeTypeOf('symbol');
    expect(createSidekick).toBeTypeOf('function');
    expect(provideSidekick).toBeTypeOf('function');
    expect(useSidekick).toBeTypeOf('function');
    expect(useSidekickToolRegistry).toBeTypeOf('function');
    expect(mirrorToolToWebMCP).toBeTypeOf('function');
    expect(useSidekickTool).toBeTypeOf('function');
    expect(useSidekickContext).toBeTypeOf('function');
    expect(useSidekickHotkey).toBeTypeOf('function');
    expect(applyA2UIMessageToSurfaces).toBeTypeOf('function');
    expect(resolveNodeProps).toBeTypeOf('function');
    expect(sanitizeProps).toBeTypeOf('function');
    expect(useSidekickClient).toBeTypeOf('function');
    expect(SidekickSurface).toBeDefined();
  });

  it('renders Vue components in happy-dom via @testing-library/vue', () => {
    const Probe = defineComponent({
      render() {
        return h('div', { 'data-testid': 'probe' }, SIDEKICK_VUE_VERSION);
      },
    });

    const { getByTestId } = render(Probe);
    expect(getByTestId('probe').textContent).toBe('0.2.0');
  });
});
