import { render } from '@testing-library/vue';
import { defineSidekickTools } from '@twoboots/sidekick-core';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { z } from 'zod';
import { createSidekick } from './registry.js';
import { useSidekickTool } from './useSidekickTool.js';
import type { WebMCPAdapter } from './webmcp.js';

const boardTools = defineSidekickTools({
  filterBoard: {
    description: 'Filter visible tasks.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['todo', 'in_progress', 'done']),
    }),
  },
});

describe('useSidekickTool', () => {
  it('auto-registers on mount, infers args type, mirrors to WebMCP, and cleans up on unmount', async () => {
    const adapterCleanup = vi.fn();
    const webMCPAdapter: WebMCPAdapter = vi.fn(() => adapterCleanup);
    const sidekick = createSidekick({ webMCPAdapter });
    const handler = vi.fn((args: { status: 'todo' | 'in_progress' | 'done' }) => args.status);

    const BoardView = defineComponent({
      setup() {
        useSidekickTool(boardTools.tools.filterBoard, handler);
        return () => h('div', 'board');
      },
    });

    const view = render(BoardView, {
      global: { plugins: [sidekick] },
    });

    expect(sidekick.activeToolNames.value).toEqual(['filterBoard']);
    expect(webMCPAdapter).toHaveBeenCalledTimes(1);

    const result = await sidekick.invokeTool('filterBoard', { status: 'in_progress' });
    expect(result).toEqual({ ok: true, result: 'in_progress' });
    expect(handler).toHaveBeenCalledWith(
      { status: 'in_progress' },
      { signal: expect.any(AbortSignal) },
    );

    view.unmount();
    expect(sidekick.activeToolNames.value).toEqual([]);
    expect(adapterCleanup).toHaveBeenCalledTimes(1);
  });

  it('skips WebMCP mirroring when mirrorWebMCP is false', () => {
    const webMCPAdapter = vi.fn();
    const sidekick = createSidekick({ webMCPAdapter });

    const View = defineComponent({
      setup() {
        useSidekickTool(boardTools.tools.filterBoard, vi.fn(), {
          mirrorWebMCP: false,
        });
        return () => h('div');
      },
    });

    render(View, { global: { plugins: [sidekick] } });
    expect(sidekick.activeToolNames.value).toEqual(['filterBoard']);
    expect(webMCPAdapter).not.toHaveBeenCalled();
  });

  it('prevents an unmounting old view from clobbering a newly mounted view registration', async () => {
    const sidekick = createSidekick();
    const oldHandler = vi.fn().mockReturnValue('from-old');
    const newHandler = vi.fn().mockReturnValue('from-new');

    const OldView = defineComponent({
      setup() {
        useSidekickTool(boardTools.tools.filterBoard, oldHandler);
        return () => h('div', 'old');
      },
    });

    const NewView = defineComponent({
      setup() {
        useSidekickTool(boardTools.tools.filterBoard, newHandler);
        return () => h('div', 'new');
      },
    });

    const oldRender = render(OldView, { global: { plugins: [sidekick] } });
    const newRender = render(NewView, { global: { plugins: [sidekick] } });

    // Unmount old view AFTER new view has mounted (route transition overlap)
    oldRender.unmount();

    expect(sidekick.activeToolNames.value).toEqual(['filterBoard']);
    expect(await sidekick.invokeTool('filterBoard', { status: 'done' })).toEqual({
      ok: true,
      result: 'from-new',
    });
    expect(oldHandler).not.toHaveBeenCalled();

    newRender.unmount();
    expect(sidekick.activeToolNames.value).toEqual([]);
  });

  it('supports manual cleanup when called outside a Vue scope', () => {
    const sidekick = createSidekick();
    const stop = useSidekickTool(boardTools.tools.filterBoard, vi.fn(), {
      sidekick,
      mirrorWebMCP: false,
    });

    expect(sidekick.activeToolNames.value).toEqual(['filterBoard']);
    stop();
    stop();
    expect(sidekick.activeToolNames.value).toEqual([]);
  });
});
