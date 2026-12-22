import { defineSidekickTools } from '@twoboots/sidekick-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { mirrorToolToWebMCP, type NativeModelContext, type WebMCPAdapter } from './webmcp.js';

const failingAdapter: WebMCPAdapter = () => {
  throw new Error('Adapter boom');
};

const testTools = defineSidekickTools({
  filterTasks: {
    description: 'Filter tasks by status.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['todo', 'done']),
    }),
  },
  deleteItem: {
    description: 'Delete an item.',
    scope: 'view',
    tier: 'explicit',
    input: z.object({
      id: z.string().min(1),
    }),
  },
});

describe('mirrorToolToWebMCP', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('degrades cleanly to a no-op during SSR when document is undefined', () => {
    vi.stubGlobal('document', undefined);
    const handler = vi.fn();

    const handle = mirrorToolToWebMCP(testTools.tools.filterTasks, handler);
    expect(handle.isSupported).toBe(false);
    expect(() => handle.dispose()).not.toThrow();

    vi.unstubAllGlobals();
  });

  it('degrades cleanly to a no-op when neither adapter nor document.modelContext is present', () => {
    const fakeDoc = {} as Document;
    const handler = vi.fn();

    const handle = mirrorToolToWebMCP(testTools.tools.filterTasks, handler, {
      document: fakeDoc,
    });
    expect(handle.isSupported).toBe(false);
    expect(() => handle.dispose()).not.toThrow();
  });

  it('mirrors tool metadata and JSON Schema through an injected webMCPAdapter', async () => {
    const cleanup = vi.fn();
    const adapterCalls: Parameters<WebMCPAdapter>[0][] = [];
    const adapter: WebMCPAdapter = (registration) => {
      adapterCalls.push(registration);
      return cleanup;
    };

    const handler = vi.fn().mockResolvedValue({ filtered: true });
    const handle = mirrorToolToWebMCP(testTools.tools.filterTasks, handler, {
      webMCPAdapter: adapter,
    });

    expect(handle.isSupported).toBe(true);
    expect(adapterCalls).toHaveLength(1);
    expect(adapterCalls[0].name).toBe('filterTasks');
    expect(adapterCalls[0].description).toBe('Filter tasks by status.');
    expect(adapterCalls[0].annotations).toEqual({ readOnlyHint: true });
    expect(adapterCalls[0].inputSchema).toMatchObject({
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['todo', 'done'],
        },
      },
      required: ['status'],
    });

    const res = await adapterCalls[0].execute({ status: 'done' });
    expect(res).toEqual({ filtered: true });
    expect(handler).toHaveBeenCalledWith({ status: 'done' }, { signal: expect.any(AbortSignal) });

    const controller = new AbortController();
    await adapterCalls[0].execute({ status: 'todo' }, { signal: controller.signal });
    expect(handler).toHaveBeenLastCalledWith({ status: 'todo' }, { signal: controller.signal });

    await expect(adapterCalls[0].execute({ status: 'invalid' })).rejects.toThrow();
    expect(handler).toHaveBeenCalledTimes(2);

    handle.dispose();
    handle.dispose();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('supports adapter returning { stop } or { unregister } cleanup objects', () => {
    const stop = vi.fn();
    const unregister = vi.fn();

    const h1 = mirrorToolToWebMCP(testTools.tools.filterTasks, vi.fn(), {
      webMCPAdapter: () => ({ stop }),
    });
    h1.dispose();
    expect(stop).toHaveBeenCalledTimes(1);

    const h2 = mirrorToolToWebMCP(testTools.tools.deleteItem, vi.fn(), {
      webMCPAdapter: () => ({ unregister }),
    });
    h2.dispose();
    expect(unregister).toHaveBeenCalledTimes(1);
  });

  it('mirrors to native document.modelContext with signal and race-safe unregisterTool', async () => {
    const registerCalls: { name: string; signal?: AbortSignal }[] = [];
    const unregisterTool = vi.fn();

    const modelContext: NativeModelContext = {
      registerTool(registration, opts) {
        registerCalls.push({ name: registration.name, signal: opts?.signal });
      },
      unregisterTool,
    };

    const fakeDoc = { modelContext } as unknown as Document;

    const first = mirrorToolToWebMCP(testTools.tools.deleteItem, vi.fn(), {
      document: fakeDoc,
    });
    expect(first.isSupported).toBe(true);
    expect(registerCalls[0].signal?.aborted).toBe(false);

    // Remount race: second registration replaces ownership token for same tool name
    const second = mirrorToolToWebMCP(testTools.tools.deleteItem, vi.fn(), {
      document: fakeDoc,
    });

    // Disposing first aborts its signal, but does NOT call unregisterTool for the newer registration
    first.dispose();
    expect(registerCalls[0].signal?.aborted).toBe(true);
    expect(unregisterTool).not.toHaveBeenCalled();

    // Disposing second calls unregisterTool once
    second.dispose();
    second.dispose();
    expect(registerCalls[1].signal?.aborted).toBe(true);
    expect(unregisterTool).toHaveBeenCalledTimes(1);
    expect(unregisterTool).toHaveBeenCalledWith('deleteItem');
  });

  it('handles adapter or native registerTool errors gracefully without throwing', () => {
    const h1 = mirrorToolToWebMCP(testTools.tools.filterTasks, vi.fn(), {
      webMCPAdapter: failingAdapter,
    });
    expect(h1.isSupported).toBe(false);

    const failingDoc = {
      modelContext: {
        registerTool() {
          throw new Error('Native boom');
        },
      },
    } as unknown as Document;
    const h2 = mirrorToolToWebMCP(testTools.tools.filterTasks, vi.fn(), {
      document: failingDoc,
    });
    expect(h2.isSupported).toBe(false);
  });
});
