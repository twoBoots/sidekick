# Tools & WebMCP

Client tools let the agent trigger live UI actions (filtering a board, switching views, focusing a card) with Zod 4 runtime validation and Vue scope cleanup.

## Define a Tool Catalog

Declare tools once in `@twoboots/sidekick-core` with `description`, `scope`, `tier`, and a Zod 4 `input` schema:

```ts
import { defineSidekickTools } from '@twoboots/sidekick-core';
import { z } from 'zod';

export const boardTools = defineSidekickTools({
  selectTask: {
    description: 'Focus a specific task card in the workspace.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      taskId: z.string().min(1),
    }),
  },
  toggleSidebar: {
    description: 'Collapse or expand the workspace navigation sidebar.',
    scope: 'app',
    tier: 'read',
    input: z.object({
      collapsed: z.boolean(),
    }),
  },
});
```

- `defineSidekickTools` freezes the definition map and throws on empty or prototype-polluting names (`__proto__`, `constructor`, `prototype`).
- `catalog.toJSONSchemas(activeNames)` calls Zod 4's `z.toJSONSchema()` to emit LLM parameter schemas.
- `catalog.validateArgs(name, rawArgs)` returns `{ ok: true, data }` or `{ ok: false, error }`.

## `app` vs `view` Scopes

- **`app`**: Mounted in the root layout (navigation, global search, theme). Stays active for the full session.
- **`view`**: Mounted in a route view or panel (`filterTasks`, `selectTask`). Registers on mount and unregisters on unmount.

## Remount Race Safety (`onScopeDispose`)

During route transitions, `<Suspense>`, or `v-if` toggles, a new component instance can mount before the old instance unmounts. Naive `map.delete(name)` on unmount would wipe the new handler.

`SidekickInstance.registerTool` prevents this with per-registration `symbol` ownership tokens:

1. `registerTool` writes `{ definition, handler, token: Symbol(name) }` into a `shallowRef` map.
2. `useSidekickTool` attaches cleanup to `onScopeDispose`.
3. Cleanup checks `current?.token !== token` before deleting. An unmounting scope cannot remove a newer mount's handler.

```ts
import { useSidekickTool } from '@twoboots/sidekick-vue';
import { boardTools } from './tools';

useSidekickTool(boardTools.tools.selectTask, async ({ taskId }, { signal }) => {
  await focusTaskCard(taskId, { signal });
  return { focused: taskId };
});
```

Handlers receive `{ signal: AbortSignal }` as their second argument (existing one-argument handlers keep working). When `useSidekickClient` cancels a turn or its stream fails, `signal` aborts so async handlers (navigation, animations, or awaits) can stop early. WebMCP calls forward the `signal` provided by the caller when present.

## Mid-Turn Tool Mounting

When a `client_tool` event sets `expectResult: true`, `useSidekickClient` waits for your handler to resolve, awaits Vue's `nextTick()`, and then posts `activeTools` alongside the tool result to `POST /tool-result`. Any view-scoped tools mounted or unmounted by that render are reported back to the host server immediately, so the model can invoke newly mounted tools in the same turn.

If a tool handler triggers async navigation (such as `router.push(...)`), resolve the handler only after the target view has mounted. Otherwise `nextTick()` runs before the new route component registers its tools.

## WebMCP Mirroring

`useSidekickTool` mirrors tools to WebMCP by default (`mirrorWebMCP !== false`) via `mirrorToolToWebMCP`:

- **Custom adapter (`webMCPAdapter`)**: Pass VueUse's `useWebMCP` (from optional peer dependency `@vueuse/core`) or a custom `WebMCPAdapter` to `createSidekick({ webMCPAdapter })` or `useSidekickTool(..., { webMCPAdapter })`.
- **Native fallback**: If no adapter is passed, `mirrorToolToWebMCP` checks `document.modelContext?.registerTool` and registers the tool with an `AbortController` signal and `WeakMap`-tracked ownership token.
- **SSR / unsupported browsers**: When `document` or `document.modelContext` is missing and no adapter is configured, `mirrorToolToWebMCP` returns `{ isSupported: false, dispose: () => {} }` as a no-op.

Each mirrored registration includes:

- `name`, `description`, and `inputSchema` (from `z.toJSONSchema`)
- `annotations: { readOnlyHint: definition.tier === 'read' }`
- `execute(rawInput)` guarded by `definition.input.safeParse(rawInput)` before calling your handler.
