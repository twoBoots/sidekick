import { render } from '@testing-library/vue';
import { defineSidekickTools } from '@twoboots/sidekick-core';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { z } from 'zod';
import {
  createSidekick,
  provideSidekick,
  SIDEKICK_INJECTION_KEY,
  useSidekick,
  useSidekickToolRegistry,
} from './registry.js';

const testTools = defineSidekickTools({
  setFilter: {
    description: 'Set board filter.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      query: z.string().min(1),
    }),
  },
  failTool: {
    description: 'Always throws.',
    scope: 'app',
    tier: 'read',
    input: z.object({}),
  },
});

describe('registry', () => {
  it('registers, lists activeToolNames, validates Zod args on invokeTool, and unregisters cleanly', async () => {
    const sidekick = createSidekick();
    const handler = vi.fn().mockResolvedValue({ ok: true });

    expect(sidekick.activeToolNames.value).toEqual([]);

    const unregister = sidekick.registerTool(testTools.tools.setFilter, handler);
    expect(sidekick.activeToolNames.value).toEqual(['setFilter']);
    expect(sidekick.tools.value.get('setFilter')?.definition.name).toBe('setFilter');

    // Invalid args rejected before handler invocation
    const invalidResult = await sidekick.invokeTool('setFilter', { query: '' });
    expect(invalidResult.ok).toBe(false);
    if (!invalidResult.ok) {
      expect(invalidResult.error).toBeInstanceOf(z.ZodError);
    }
    expect(handler).not.toHaveBeenCalled();

    // Unknown tool
    const unknownResult = await sidekick.invokeTool('missingTool', {});
    expect(unknownResult.ok).toBe(false);

    // Prototype keys rejected safely
    const protoResult = await sidekick.invokeTool('constructor', {});
    expect(protoResult.ok).toBe(false);

    // Valid invocation
    const validResult = await sidekick.invokeTool('setFilter', { query: 'urgent' });
    expect(validResult).toEqual({ ok: true, result: { ok: true } });
    expect(handler).toHaveBeenCalledWith({ query: 'urgent' }, { signal: expect.any(AbortSignal) });

    unregister();
    expect(sidekick.activeToolNames.value).toEqual([]);
  });

  it('prevents stale unregister from clobbering a newer registration of the same tool', async () => {
    const sidekick = createSidekick();
    const oldHandler = vi.fn().mockReturnValue('old');
    const newHandler = vi.fn().mockReturnValue('new');

    const unregisterOld = sidekick.registerTool(testTools.tools.setFilter, oldHandler);
    const unregisterNew = sidekick.registerTool(testTools.tools.setFilter, newHandler);

    // Stale unmount cleanup should be a no-op
    unregisterOld();
    expect(sidekick.activeToolNames.value).toEqual(['setFilter']);

    const res = await sidekick.invokeTool('setFilter', { query: 'hello' });
    expect(res).toEqual({ ok: true, result: 'new' });
    expect(oldHandler).not.toHaveBeenCalled();

    unregisterNew();
    expect(sidekick.activeToolNames.value).toEqual([]);
  });

  it('captures handler errors as { ok: false, error }', async () => {
    const sidekick = createSidekick();
    sidekick.registerTool(testTools.tools.failTool, () => {
      throw new Error('handler exploded');
    });

    const result = await sidekick.invokeTool('failTool', {});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBe('handler exploded');
    }
  });

  it('evaluates context getters lazily and protects against remount races', () => {
    const sidekick = createSidekick();
    const getter1 = vi.fn(() => ({ name: 'alpha' }));
    const getter2 = vi.fn(() => ({ name: 'beta' }));

    const unregister1 = sidekick.registerContext('board', getter1);
    expect(getter1).not.toHaveBeenCalled();

    expect(sidekick.getContextSnapshot()).toEqual({ board: { name: 'alpha' } });
    expect(getter1).toHaveBeenCalledTimes(1);

    const unregister2 = sidekick.registerContext('board', getter2);
    unregister1();
    expect(sidekick.getContextSnapshot()).toEqual({ board: { name: 'beta' } });

    unregister2();
    expect(sidekick.getContextSnapshot()).toEqual({});
  });

  it('rejects empty or prototype-polluting tool and context names', () => {
    const sidekick = createSidekick();
    expect(() => sidekick.registerContext('', () => null)).toThrow();
    expect(() => sidekick.registerContext('__proto__', () => null)).toThrow();
    expect(() => sidekick.registerContext('constructor', () => null)).toThrow();
  });

  it('provides and injects SidekickInstance via plugin install and provideSidekick', async () => {
    const Child = defineComponent({
      setup() {
        const instance = useSidekick();
        const registry = useSidekickToolRegistry();
        registry.registerTool(testTools.tools.setFilter, ({ query }) => query.toUpperCase());
        return { instance, registry };
      },
      render() {
        return h('div', { 'data-testid': 'tools' }, this.registry.activeToolNames.value.join(','));
      },
    });

    const sidekick = createSidekick();
    const { getByTestId } = render(Child, {
      global: {
        plugins: [sidekick],
      },
    });

    expect(getByTestId('tools').textContent).toBe('setFilter');
    expect(await sidekick.invokeTool('setFilter', { query: 'abc' })).toEqual({
      ok: true,
      result: 'ABC',
    });

    // Also verify provideSidekick inside parent component setup
    const Parent = defineComponent({
      setup() {
        const provided = provideSidekick();
        expect(SIDEKICK_INJECTION_KEY).toBeTypeOf('symbol');
        return { provided };
      },
      render() {
        return h(Child);
      },
    });

    const secondRender = render(Parent);
    expect(secondRender.getAllByTestId('tools')[1]?.textContent).toBe('setFilter');
  });

  it('throws a descriptive error when useSidekick is called without provider', () => {
    const Orphan = defineComponent({
      setup() {
        useSidekick();
        return {};
      },
      render() {
        return h('div');
      },
    });

    expect(() => render(Orphan)).toThrow(/Sidekick instance not found/);
  });

  it('forwards explicit AbortSignal to tool handlers and defaults to an unaborted signal', async () => {
    const sidekick = createSidekick();
    const seenSignals: AbortSignal[] = [];

    sidekick.registerTool(testTools.tools.setFilter, (_args, { signal }) => {
      seenSignals.push(signal);
      return { aborted: signal.aborted };
    });

    const controller = new AbortController();
    const res1 = await sidekick.invokeTool(
      'setFilter',
      { query: 'a' },
      { signal: controller.signal },
    );
    expect(res1).toEqual({ ok: true, result: { aborted: false } });
    expect(seenSignals[0]).toBe(controller.signal);

    const res2 = await sidekick.invokeTool('setFilter', { query: 'b' });
    expect(res2).toEqual({ ok: true, result: { aborted: false } });
    expect(seenSignals[1]).toBeInstanceOf(AbortSignal);
    expect(seenSignals[1].aborted).toBe(false);
  });
});
