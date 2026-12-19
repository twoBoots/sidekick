# Tools & WebMCP Mirroring

Client-side UI tools let the AI sidekick drive application state directly—such as filtering a task board, switching tabs, or opening a detail drawer—while enforcing strict Zod 4 validation and Vue component lifecycle scoping.

## Defining a Tool Catalog

Use `defineSidekickTools` in `@twoboots/sidekick-core` to declare every tool with its `description`, `scope`, `tier`, and `input` Zod 4 schema:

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

- `defineSidekickTools` freezes the definition map and rejects empty or prototype-polluting names (`__proto__`, `constructor`, `prototype`).
- `catalog.toJSONSchemas(activeNames)` uses Zod 4's native `z.toJSONSchema()` to emit LLM-ready parameter schemas.
- `catalog.validateArgs(name, rawArgs)` returns `{ ok: true, data }` or `{ ok: false, error }`.

## `app` vs `view` Scopes

- **`app` scope**: Registered in your root shell or layout component (e.g. navigation, theme, global search) and remains active for the entire session.
- **`view` scope**: Registered inside route views or feature panels (e.g. `filterTasks`, `selectTask`) so tools automatically appear when the user enters a view and vanish when they leave.

## Identity-Checked `onScopeDispose` Remount Safety

When a component remounts rapidly (for example, during Vue `<Suspense>`, `v-if` toggles, or route transitions), an older instance's unmount cleanup could accidentally delete a newly mounted instance's registration for the same tool name.

`SidekickInstance.registerTool` solves this with unique per-registration `symbol` ownership tokens:

1. `registerTool` stores `{ definition, handler, token: Symbol(name) }` in a `shallowRef` map.
2. When `useSidekickTool` runs inside an active Vue effect scope, it attaches `onScopeDispose(cleanup)`.
3. On disposal, `cleanup` checks `current?.token !== token` before deleting the entry—so an older scope never removes a newer mount's handler.

```ts
import { useSidekickTool } from '@twoboots/sidekick-vue';
import { boardTools } from './tools';

// Automatically registered on mount and identity-safely removed on scope dispose
useSidekickTool(boardTools.tools.selectTask, async ({ taskId }) => {
  await focusTaskCard(taskId);
  return { focused: taskId };
});
```

## Progressive WebMCP Mirroring

`useSidekickTool` progressively mirrors tools to browser WebMCP (`mirrorWebMCP !== false` by default) via `mirrorToolToWebMCP`:

- **Custom Adapter (`webMCPAdapter`)**: Pass VueUse's `useWebMCP` (from optional peer dependency `@vueuse/core`) or a custom `WebMCPAdapter` to `createSidekick({ webMCPAdapter })` or `useSidekickTool(..., { webMCPAdapter })`.
- **Native Browser Fallback**: When no custom adapter is supplied, `mirrorToolToWebMCP` checks for `document.modelContext?.registerTool` and registers the tool with an `AbortController` signal and `WeakMap`-tracked ownership token.
- **SSR & Unsupported Environments**: Outside browsers or when neither an adapter nor `document.modelContext` exists, `mirrorToolToWebMCP` returns `{ isSupported: false, dispose: () => {} }` cleanly with zero side effects.

Each mirrored registration includes:

- `name`, `description`, and `inputSchema` (generated via `z.toJSONSchema`)
- `annotations: { readOnlyHint: definition.tier === 'read' }`
- `execute(rawInput)` wrapped with `definition.input.safeParse(rawInput)` before invoking your handler.
