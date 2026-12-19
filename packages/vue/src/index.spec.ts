import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import { SIDEKICK_VUE_VERSION } from './index.js';

describe('@twoboots/sidekick-vue smoke', () => {
  it('exports the package version and resolves @twoboots/sidekick-core', () => {
    expect(SIDEKICK_VUE_VERSION).toBe('0.1.0');
    expect(SIDEKICK_CORE_VERSION).toBe('0.1.0');
  });

  it('renders Vue components in happy-dom via @testing-library/vue', () => {
    const Probe = defineComponent({
      render() {
        return h('div', { 'data-testid': 'probe' }, SIDEKICK_VUE_VERSION);
      },
    });

    const { getByTestId } = render(Probe);
    expect(getByTestId('probe').textContent).toBe('0.1.0');
  });
});
