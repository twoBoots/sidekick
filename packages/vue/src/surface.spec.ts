import type { A2UIComponentNode } from '@twoboots/sidekick-core';
import { describe, expect, it } from 'vitest';
import {
  applyA2UIMessageToSurfaces,
  resolveNodeProps,
  sanitizeProps,
  type A2UISurfaceState,
} from './surface.js';

const noopHandler = () => {};

describe('surface reducers and prop helpers', () => {
  it('applies updateComponents, updateDataModel (upsert/delete), and deleteSurface immutably', () => {
    const initial: ReadonlyMap<string, A2UISurfaceState> = new Map();

    const afterComponents = applyA2UIMessageToSurfaces(initial, {
      version: '1.0',
      updateComponents: {
        surfaceId: 'summary',
        components: [
          { id: 'root', component: 'Column', children: ['stat-1'] },
          {
            id: 'stat-1',
            component: 'StatCard',
            label: 'Open',
            count: { '@path': '/counts/open' },
          },
        ],
      },
    });

    expect(initial.size).toBe(0);
    const s1 = afterComponents.get('summary');
    expect(s1?.rootIds).toEqual(['root']);
    expect(s1?.components.size).toBe(2);

    const afterData1 = applyA2UIMessageToSurfaces(afterComponents, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 'summary',
        path: '/counts/open',
        value: 7,
      },
    });

    expect(afterData1.get('summary')?.dataModel).toEqual({ counts: { open: 7 } });

    const afterData2 = applyA2UIMessageToSurfaces(afterData1, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 'summary',
        path: '/counts/open',
        value: null,
      },
    });

    expect(afterData2.get('summary')?.dataModel).toEqual({ counts: {} });

    const afterDelete = applyA2UIMessageToSurfaces(afterData2, {
      version: '1.0',
      deleteSurface: { surfaceId: 'summary' },
    });
    expect(afterDelete.size).toBe(0);

    // Deleting missing surface returns same map reference
    expect(
      applyA2UIMessageToSurfaces(afterDelete, {
        version: '1.0',
        deleteSurface: { surfaceId: 'nonexistent' },
      }),
    ).toBe(afterDelete);
  });

  it('handles updateDataModel arriving before updateComponents and cyclic graphs safely', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();
    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateDataModel: {
        surfaceId: 's1',
        value: { title: 'Hello' },
      },
    });

    expect(surfaces.get('s1')?.dataModel).toEqual({ title: 'Hello' });
    expect(surfaces.get('s1')?.rootIds).toEqual([]);

    surfaces = applyA2UIMessageToSurfaces(surfaces, {
      version: '1.0',
      updateComponents: {
        surfaceId: 's1',
        components: [
          { id: 'a', component: 'Box', children: ['b'] },
          { id: 'b', component: 'Box', children: ['a'] },
        ],
      },
    });

    expect(surfaces.get('s1')?.rootIds).toEqual(['a']);
  });

  it('resolves nested { "@path" } bindings and arrays against dataModel', () => {
    const node: A2UIComponentNode = {
      id: 'card-1',
      component: 'Card',
      children: ['child-1'],
      title: { '@path': '/board/title' },
      meta: {
        count: { '@path': '/board/count' },
        staticTag: 'v1',
      },
      items: [{ '@path': '/items/0' }, 'static-item'],
    };

    const resolved = resolveNodeProps(node, {
      board: { title: 'Sprint 12', count: 4 },
      items: ['first'],
    });

    expect(resolved).toEqual({
      title: 'Sprint 12',
      meta: {
        count: 4,
        staticTag: 'v1',
      },
      items: ['first', 'static-item'],
    });
    expect(resolved).not.toHaveProperty('id');
    expect(resolved).not.toHaveProperty('component');
    expect(resolved).not.toHaveProperty('children');
  });

  it('strips forbidden HTML, prototype, and string-valued on* event props', () => {
    const sanitized = sanitizeProps({
      title: 'Safe',
      innerHTML: '<img src=x onerror=alert(1)>',
      outerHTML: '<script>evil()</script>',
      textContent: 'hijack',
      'v-html': '<b>bad</b>',
      onclick: 'alert(1)',
      onMouseOver: 'steal()',
      onClick: noopHandler,
    });

    expect(sanitized).toEqual({
      title: 'Safe',
      onClick: noopHandler,
    });
  });

  it('records creating turnId and preserves it across updates from later turns', () => {
    let surfaces: ReadonlyMap<string, A2UISurfaceState> = new Map();

    surfaces = applyA2UIMessageToSurfaces(
      surfaces,
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'card-1',
          components: [{ id: 'root', component: 'Card', title: 'Initial' }],
        },
      },
      'turn-1',
    );
    expect(surfaces.get('card-1')?.turnId).toBe('turn-1');

    surfaces = applyA2UIMessageToSurfaces(
      surfaces,
      {
        version: '1.0',
        updateDataModel: {
          surfaceId: 'card-1',
          path: '/count',
          value: 42,
        },
      },
      'turn-2',
    );
    expect(surfaces.get('card-1')?.turnId).toBe('turn-1');

    surfaces = applyA2UIMessageToSurfaces(
      surfaces,
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'card-1',
          components: [{ id: 'root', component: 'Card', title: 'Updated' }],
        },
      },
      'turn-3',
    );
    expect(surfaces.get('card-1')?.turnId).toBe('turn-1');
  });
});
