# Getting Started

`@twoboots/sidekick` is a modular, headless-first Vue 3.5+ framework for embedding an AI sidekick into web applications. It separates protocol contracts (`@twoboots/sidekick-core`), reactive Vue composables and A2UI rendering (`@twoboots/sidekick-vue`), and optional browser voice (`@twoboots/sidekick-voice`).

## Installation

Install the core and Vue packages along with their peer dependencies (`vue` ^3.5.0 and `zod` ^4.x):

```bash
npm install @twoboots/sidekick-core @twoboots/sidekick-vue vue zod
```

Optionally add `@twoboots/sidekick-voice` for Deepgram Flux push-to-talk and hands-free live voice, and `@vueuse/core` if you want to pass `useWebMCP` as a progressive WebMCP adapter:

```bash
npm install @twoboots/sidekick-voice
```

## Quickstart: Task Board Workspace

### 1. Define Shared Client Tool Contracts

Keep tool definitions in a shared module imported by both your Vue frontend and your backend agent server. The client only transmits active tool names (`activeTools`), while the server serializes the canonical JSON Schemas via `toJSONSchemas()`.

```ts
// shared/tools.ts
import { defineSidekickTools } from '@twoboots/sidekick-core';
import { z } from 'zod';

export const workspaceTools = defineSidekickTools({
  filterTasks: {
    description: 'Filter visible workspace tasks by status.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['todo', 'in_progress', 'done']),
    }),
  },
  archiveProject: {
    description: 'Archive an entire workspace project.',
    scope: 'app',
    tier: 'explicit',
    input: z.object({
      projectId: z.string().min(1),
    }),
  },
});
```

### 2. Provide Sidekick in Your Root App

Install or provide a Sidekick instance at the root of your Vue application using `provideSidekick()` (inside `setup()`) or `app.use(createSidekick())`:

```vue
<!-- App.vue -->
<script setup lang="ts">
import { provideSidekick } from '@twoboots/sidekick-vue';
import TaskBoard from './TaskBoard.vue';

provideSidekick();
</script>

<template>
  <TaskBoard />
</template>
```

### 3. Register View Tools, Stream Turns, and Render A2UI Surfaces

Inside your workspace view, register view-scoped tools with `useSidekickTool`, expose active context with `useSidekickContext`, stream turns via `useSidekickClient`, and render A2UI v1.0 surfaces through your approved component catalog with `SidekickSurface`:

```vue
<!-- TaskBoard.vue -->
<script setup lang="ts">
import { defineComponent, h, ref, type Component } from 'vue';
import {
  SidekickSurface,
  useSidekickClient,
  useSidekickContext,
  useSidekickTool,
} from '@twoboots/sidekick-vue';
import { workspaceTools } from './shared/tools';

const activeFilter = ref<'todo' | 'in_progress' | 'done'>('todo');

useSidekickTool(workspaceTools.tools.filterTasks, ({ status }) => {
  activeFilter.value = status;
  return { appliedFilter: status };
});

useSidekickContext('board', () => ({
  activeFilter: activeFilter.value,
}));

const client = useSidekickClient({
  streamEndpoint: '/api/sidekick/stream',
  actionEndpoint: '/api/sidekick/action',
  onInvalidate: (keys) => {
    console.log('Refresh workspace queries:', keys);
  },
});

const TaskMetric = defineComponent({
  props: {
    label: { type: String, required: true },
    count: { type: Number, default: 0 },
  },
  setup(props) {
    return () => h('div', `${props.label}: ${props.count}`);
  },
});

const catalog: Record<string, Component> = { TaskMetric };
</script>

<template>
  <button @click="client.sendCommand('Show tasks in progress')">Run Quick Command</button>

  <SidekickSurface
    v-for="[id, surface] in client.surfaces.value"
    :key="id"
    :surface="surface"
    :catalog="catalog"
  />
</template>
```

## Next Steps

- Understand the [Architecture & Security Model](./architecture.md)
- Explore [Tools & WebMCP Mirroring](./tools-and-webmcp.md)
- Learn how [A2UI v1.0 Surfaces](./a2ui.md) render safely
- Configure [Dual Interaction Modes & 3-Tier Approvals](./modes-and-approvals.md)
- Add [Deepgram Flux Voice](./voice.md)
