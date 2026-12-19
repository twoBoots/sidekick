import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createSidekick } from './registry.js';
import { useSidekickContext } from './useSidekickContext.js';

describe('useSidekickContext', () => {
  it('registers a lazy context slice, reflects reactive updates, and cleans up on unmount', () => {
    const sidekick = createSidekick();
    const selectedIds = ref<string[]>(['task-1']);
    const getterSpy = vi.fn(() => ({ selectedIds: selectedIds.value }));

    const BoardContext = defineComponent({
      setup() {
        useSidekickContext('board', getterSpy);
        return () => h('div', 'board-context');
      },
    });

    const view = render(BoardContext, { global: { plugins: [sidekick] } });
    expect(getterSpy).not.toHaveBeenCalled();

    expect(sidekick.getContextSnapshot()).toEqual({
      board: { selectedIds: ['task-1'] },
    });
    expect(getterSpy).toHaveBeenCalledTimes(1);

    selectedIds.value = ['task-1', 'task-2'];
    expect(sidekick.getContextSnapshot()).toEqual({
      board: { selectedIds: ['task-1', 'task-2'] },
    });

    view.unmount();
    expect(sidekick.getContextSnapshot()).toEqual({});
  });

  it('prevents stale context unmount from removing a newer slice with the same key', () => {
    const sidekick = createSidekick();

    const OldSlice = defineComponent({
      setup() {
        useSidekickContext('activePanel', () => 'old-panel');
        return () => h('div');
      },
    });

    const NewSlice = defineComponent({
      setup() {
        useSidekickContext('activePanel', () => 'new-panel');
        return () => h('div');
      },
    });

    const oldView = render(OldSlice, { global: { plugins: [sidekick] } });
    const newView = render(NewSlice, { global: { plugins: [sidekick] } });

    oldView.unmount();
    expect(sidekick.getContextSnapshot()).toEqual({ activePanel: 'new-panel' });

    newView.unmount();
    expect(sidekick.getContextSnapshot()).toEqual({});
  });

  it('supports manual cleanup outside a Vue scope', () => {
    const sidekick = createSidekick();
    const stop = useSidekickContext('route', () => '/board', { sidekick });

    expect(sidekick.getContextSnapshot()).toEqual({ route: '/board' });
    stop();
    stop();
    expect(sidekick.getContextSnapshot()).toEqual({});
  });
});
