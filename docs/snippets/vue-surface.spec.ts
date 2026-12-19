import { defineSidekickTools } from '@twoboots/sidekick-core';
import {
  applyA2UIMessageToSurfaces,
  provideSidekick,
  SidekickSurface,
  useSidekickTool,
  type A2UISurfaceState,
} from '@twoboots/sidekick-vue';
import { render } from '@testing-library/vue';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, shallowRef, type Component } from 'vue';
import { z } from 'zod';

const TaskTools = defineSidekickTools({
  highlightTask: {
    description: 'Highlight a task card on the board.',
    scope: 'view',
    tier: 'read',
    input: z.object({ taskId: z.string().min(1) }),
  },
});

const TaskMetric = defineComponent({
  name: 'TaskMetric',
  props: {
    label: { type: String, required: true },
    count: { type: Number, default: 0 },
  },
  setup(props) {
    return () => h('div', { 'data-testid': 'task-metric' }, `${props.label}: ${props.count}`);
  },
});

const catalog: Record<string, Component> = {
  TaskMetric,
};

describe('docs snippet: vue-surface', () => {
  it('provides Sidekick, registers a scoped tool, and renders an A2UI v1.0 surface with @path binding', async () => {
    const highlighted: string[] = [];
    const surfaces = shallowRef<ReadonlyMap<string, A2UISurfaceState>>(new Map());

    surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'board-summary',
        components: [
          {
            id: 'open-metric',
            component: 'TaskMetric',
            label: 'Open Tasks',
            count: { '@path': '/board/openCount' },
          },
        ],
      },
    });

    surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 'board-summary',
        path: '/board/openCount',
        value: 7,
      },
    });

    let invokedResult: unknown;

    const BoardHost = defineComponent({
      setup() {
        const sidekick = provideSidekick();

        useSidekickTool(
          TaskTools.tools.highlightTask,
          ({ taskId }) => {
            highlighted.push(taskId);
            return { highlighted: taskId };
          },
          { sidekick, mirrorWebMCP: false },
        );

        void sidekick.invokeTool('highlightTask', { taskId: 'TASK-42' }).then((res) => {
          invokedResult = res;
        });

        return () =>
          h(SidekickSurface, {
            surface: surfaces.value.get('board-summary'),
            catalog,
          });
      },
    });

    const { getByTestId } = render(BoardHost);
    await vi.waitFor(() => {
      expect(invokedResult).toEqual({ ok: true, result: { highlighted: 'TASK-42' } });
    });

    expect(getByTestId('task-metric').textContent).toBe('Open Tasks: 7');
    expect(highlighted).toEqual(['TASK-42']);
  });
});
