import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, shallowRef, type Component } from 'vue';
import SidekickSurface from './SidekickSurface.vue';
import { applyA2UIMessageToSurfaces, type A2UISurfaceState } from './surface.js';

const Column = defineComponent({
  name: 'CatalogColumn',
  setup(_, { slots }) {
    return () => h('div', { 'data-testid': 'column' }, slots.default?.());
  },
});

const StatCard = defineComponent({
  name: 'CatalogStatCard',
  props: {
    label: { type: String, required: true },
    count: { type: Number, default: 0 },
    onclick: { type: String, default: undefined },
    innerHTML: { type: String, default: undefined },
  },
  setup(props) {
    return () =>
      h(
        'div',
        {
          'data-testid': 'stat-card',
          'data-has-onclick': String(props.onclick !== undefined),
          'data-has-innerhtml': String(props.innerHTML !== undefined),
        },
        `${props.label}:${props.count}`,
      );
  },
});

const catalog: Record<string, Component> = {
  Column,
  StatCard,
};

describe('SidekickSurface.vue', () => {
  it('renders a valid A2UI tree and updates reactively when dataModel changes', async () => {
    const surfaces = shallowRef<ReadonlyMap<string, A2UISurfaceState>>(new Map());
    surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'main',
        components: [
          { id: 'root', component: 'Column', children: ['c1'] },
          { id: 'c1', component: 'StatCard', label: 'Tasks', count: { '@path': '/tasks/open' } },
        ],
      },
    });
    surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 'main',
        path: '/tasks/open',
        value: 3,
      },
    });

    const Host = defineComponent({
      setup() {
        return () =>
          h(SidekickSurface, {
            surface: surfaces.value.get('main'),
            catalog,
          });
      },
    });

    const { getByTestId } = render(Host);
    expect(getByTestId('column')).toBeTruthy();
    expect(getByTestId('stat-card').textContent).toBe('Tasks:3');

    surfaces.value = applyA2UIMessageToSurfaces(surfaces.value, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 'main',
        path: '/tasks/open',
        value: 9,
      },
    });

    await Promise.resolve();
    expect(getByTestId('stat-card').textContent).toBe('Tasks:9');
  });

  it('rejects unknown and prototype-chain component names and renders #fallback slot', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();
    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'main',
        components: [
          { id: 'root', component: 'Column', children: ['unknown-1', 'proto-1', 'proto-2'] },
          { id: 'unknown-1', component: 'ScriptTag' },
          { id: 'proto-1', component: 'constructor' },
          { id: 'proto-2', component: 'toString' },
        ],
      },
    });

    const Host = defineComponent({
      setup() {
        return () =>
          h(
            SidekickSurface,
            {
              surface: surfaces.get('main'),
              catalog,
            },
            {
              fallback: ({ node }: { node: { id: string; component: string } }) =>
                h('span', { 'data-testid': `fallback-${node.id}` }, `unknown:${node.component}`),
            },
          );
      },
    });

    const { getByTestId } = render(Host);
    expect(getByTestId('fallback-unknown-1').textContent).toBe('unknown:ScriptTag');
    expect(getByTestId('fallback-proto-1').textContent).toBe('unknown:constructor');
    expect(getByTestId('fallback-proto-2').textContent).toBe('unknown:toString');
  });

  it('breaks cyclic child references without infinite recursion', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();
    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'cycle',
        components: [
          { id: 'a', component: 'Column', children: ['b'] },
          { id: 'b', component: 'Column', children: ['a', 'leaf'] },
          { id: 'leaf', component: 'StatCard', label: 'SafeLeaf', count: 1 },
        ],
      },
    });

    const { getAllByTestId, getByTestId } = render(SidekickSurface, {
      props: {
        surface: surfaces.get('cycle'),
        catalog,
      },
    });

    expect(getAllByTestId('column')).toHaveLength(2);
    expect(getByTestId('stat-card').textContent).toBe('SafeLeaf:1');
  });

  it('strips forbidden HTML and string event props before passing to host components', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();
    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'xss',
        components: [
          {
            id: 'card',
            component: 'StatCard',
            label: 'Clean',
            count: 5,
            innerHTML: '<img src=x onerror=alert(1)>',
            outerHTML: '<script>bad()</script>',
            textContent: 'override',
            'v-html': '<b>evil</b>',
            onclick: 'alert(1)',
          },
        ],
      },
    });

    const { getByTestId } = render(SidekickSurface, {
      props: {
        surface: surfaces.get('xss'),
        catalog,
      },
    });

    const card = getByTestId('stat-card');
    expect(card.textContent).toBe('Clean:5');
    expect(card.getAttribute('data-has-onclick')).toBe('false');
    expect(card.getAttribute('data-has-innerhtml')).toBe('false');
  });

  it('supports optional rootId filtering and undefined surface safely', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();
    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'multi',
        components: [
          { id: 'first', component: 'StatCard', label: 'First', count: 1 },
          { id: 'second', component: 'StatCard', label: 'Second', count: 2 },
        ],
      },
    });

    const filtered = render(SidekickSurface, {
      props: {
        surface: surfaces.get('multi'),
        catalog,
        rootId: 'second',
      },
    });
    expect(filtered.getAllByTestId('stat-card')).toHaveLength(1);
    expect(filtered.getByTestId('stat-card').textContent).toBe('Second:2');

    const empty = render(SidekickSurface, {
      props: {
        surface: undefined,
        catalog,
      },
    });
    expect(empty.container.textContent).toBe('');
  });
});
