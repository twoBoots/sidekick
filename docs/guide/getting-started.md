# Getting Started

`@twoboots/sidekick` splits AI sidekick integration into three packages:

- `@twoboots/sidekick-core`: Zod 4 tool contracts, SSE parser, A2UI v1.0 schemas, and approval/mode types. No Vue or DOM dependencies.
- `@twoboots/sidekick-vue`: Vue 3.5+ composables, reactive tool/context registry, WebMCP mirroring, and `SidekickSurface.vue`.
- `@twoboots/sidekick-voice`: Optional Deepgram Flux STT/TTS composable and browser PCM16 audio adapters.

## Install

Install from GitHub Release tarballs (no npm registry or auth token required) alongside `vue` (`^3.5.0`) and `zod` (`^4.6.7`):

```json
{
  "dependencies": {
    "@twoboots/sidekick-core": "https://github.com/twoBoots/sidekick/releases/download/v0.5.1/twoboots-sidekick-core-0.5.1.tgz",
    "@twoboots/sidekick-vue": "https://github.com/twoBoots/sidekick/releases/download/v0.5.1/twoboots-sidekick-vue-0.5.1.tgz",
    "@twoboots/sidekick-voice": "https://github.com/twoBoots/sidekick/releases/download/v0.5.1/twoboots-sidekick-voice-0.5.1.tgz",
    "vue": "^3.5.0",
    "zod": "^4.6.7"
  }
}
```

`@twoboots/sidekick-voice` is optional. Install `@vueuse/core` if you want to pass `useWebMCP` as a custom WebMCP adapter.

## Quickstart

### 1. Define Shared Tool Contracts

Put tool definitions in a shared module imported by both frontend and backend. The browser only sends active tool names (`activeTools`). The server resolves canonical schemas via `toJSONSchemas()`.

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

### 2. Provide Sidekick at App Root

Call `provideSidekick()` in root `setup()` or register `app.use(createSidekick())`.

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

If you call `useSidekickTool` or `useSidekickClient` in the same component as `provideSidekick()`, pass `{ sidekick }` explicitly - Vue `inject()` only walks ancestor components.

### 3. Bind Tools, Stream Turns, Render Surfaces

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

## Next

- [Architecture & Security](./architecture.md)
- [Tools & WebMCP](./tools-and-webmcp.md)
- [A2UI v1.0 Surfaces](./a2ui.md)
- [Modes & Approvals](./modes-and-approvals.md)
- [Voice (Deepgram Flux)](./voice.md)
