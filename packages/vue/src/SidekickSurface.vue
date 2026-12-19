<script setup lang="ts">
import type { A2UIComponentNode } from '@twoboots/sidekick-core';
import {
  computed,
  defineComponent,
  Fragment,
  h,
  type Component,
  type PropType,
  type VNode,
} from 'vue';
import { resolveNodeProps, sanitizeProps, type A2UISurfaceState } from './surface.js';

const props = defineProps<{
  surface?: A2UISurfaceState;
  catalog: Record<string, Component>;
  rootId?: string;
}>();

defineSlots<{
  fallback?: (slotProps: { node: A2UIComponentNode }) => unknown;
}>();

const effectiveRootIds = computed<readonly string[]>(() => {
  if (props.surface === undefined) {
    return [];
  }
  if (props.rootId !== undefined) {
    return props.surface.components.has(props.rootId) ? [props.rootId] : [];
  }
  return props.surface.rootIds;
});

function renderNode(
  nodeId: string,
  surface: A2UISurfaceState,
  catalog: Record<string, Component>,
  visited: ReadonlySet<string>,
  fallbackSlot?: (slotProps: { node: A2UIComponentNode }) => VNode[],
): VNode | null {
  if (visited.has(nodeId)) {
    return null;
  }

  const node = surface.components.get(nodeId);
  if (node === undefined) {
    return null;
  }

  if (!Object.hasOwn(catalog, node.component)) {
    if (fallbackSlot === undefined) {
      return null;
    }
    return h(Fragment, null, fallbackSlot({ node }));
  }

  const resolvedComponent = catalog[node.component];
  const nextVisited = new Set(visited);
  nextVisited.add(nodeId);

  const cleanProps = sanitizeProps(resolveNodeProps(node, surface.dataModel));
  const childIds = node.children ?? [];
  const renderedChildren: VNode[] = [];

  for (const childId of childIds) {
    const childVNode = renderNode(childId, surface, catalog, nextVisited, fallbackSlot);
    if (childVNode !== null) {
      renderedChildren.push(childVNode);
    }
  }

  return h(
    resolvedComponent,
    cleanProps,
    renderedChildren.length > 0 ? { default: () => renderedChildren } : undefined,
  );
}

const SurfaceNode = defineComponent({
  name: 'SidekickSurfaceNode',
  props: {
    nodeId: {
      type: String,
      required: true,
    },
    surface: {
      type: Object as PropType<A2UISurfaceState>,
      required: true,
    },
    catalog: {
      type: Object as PropType<Record<string, Component>>,
      required: true,
    },
  },
  setup(nodeProps, { slots }) {
    const rootVisited = new Set<string>();
    return (): VNode | null =>
      renderNode(
        nodeProps.nodeId,
        nodeProps.surface,
        nodeProps.catalog,
        rootVisited,
        slots.fallback !== undefined ? (slotProps) => slots.fallback?.(slotProps) ?? [] : undefined,
      );
  },
});
</script>

<template>
  <template v-if="surface !== undefined">
    <SurfaceNode
      v-for="id in effectiveRootIds"
      :key="id"
      :node-id="id"
      :surface="surface"
      :catalog="catalog"
    >
      <template v-if="$slots.fallback" #fallback="slotProps">
        <slot name="fallback" v-bind="slotProps" />
      </template>
    </SurfaceNode>
  </template>
</template>
