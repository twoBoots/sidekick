# A2UI v1.0 Declarative Surfaces

Sidekick adopts the **A2UI v1.0** declarative JSON UI protocol so an agent can stream rich cards, metrics, lists, and forms without ever generating raw HTML, CSS strings, or executable JavaScript.

## Protocol Envelope (`A2UIMessageSchema`)

Every A2UI frame carries `version: '1.0'` and exactly one operation:

1. **`updateComponents`**: Upserts a flat adjacency list of component nodes (`id`, `component`, optional `children: string[]`, and serializable props) into `surfaceId`. Root nodes are automatically inferred as nodes not referenced by any `children` array.
2. **`updateDataModel`**: Mutates the surface's reactive data model at an **RFC 6901 JSON Pointer** `path`:
   - Omitted `path` or `'/'` replaces the root model (or resets to `{}` when `value === null`).
   - Nested paths auto-create missing intermediate objects and upsert `value`.
   - `value === null` deletes the target key if present.
3. **`deleteSurface`**: Removes `surfaceId` from the active surfaces map.

### Data Binding (`{ "@path": "/..." }`)

Component props can reference values in the surface's `dataModel` using `{ "@path": "/pointer/to/value" }`. When `updateDataModel` patches the model, `SidekickSurface.vue` re-resolves bindings reactively without resending the component tree.

```ts
import { applyDataModelUpdate } from '@twoboots/sidekick-core';

let dataModel: Record<string, unknown> = {};
dataModel = applyDataModelUpdate(dataModel, '/board/openCount', 12);
dataModel = applyDataModelUpdate(dataModel, '/board/staleBanner', true);
dataModel = applyDataModelUpdate(dataModel, '/board/staleBanner', null); // deleted
// dataModel === { board: { openCount: 12 } }
```

## Host Component Catalog Contract

Use `defineA2UICatalog` in `@twoboots/sidekick-core` to declare your server/shared catalog manifest with Zod 4 prop schemas, then serialize it for your LLM prompt via `toJSONSchemas()` and validate incoming props with `validateProps()`:

```ts
import { defineA2UICatalog } from '@twoboots/sidekick-core';
import { z } from 'zod';

export const a2uiCatalog = defineA2UICatalog({
  TaskColumn: {
    description: 'Vertical container stacking child components.',
  },
  TaskMetric: {
    description: 'Displays a numeric KPI counter for the workspace.',
    props: z.object({
      label: z.string(),
      count: z.number(),
    }),
  },
});
```

On the Vue client, pass a matching `Record<string, Component>` map to `SidekickSurface`:

```vue
<SidekickSurface :surface="surface" :catalog="vueCatalog">
  <template #fallback="{ node }">
    <div>Unsupported component: {{ node.component }}</div>
  </template>
</SidekickSurface>
```

## Security & Cycle Protection in `SidekickSurface.vue`

- **Strict Catalog Lookup**: `SidekickSurface.vue` checks `Object.hasOwn(catalog, node.component)`. Prototype keys (`constructor`, `toString`, `__proto__`) and unlisted component names are rejected and routed to the optional `#fallback` slot (or omitted if no fallback slot is provided).
- **Prop Sanitization (`sanitizeProps`)**: Before passing props to Vue's `h()`, Sidekick strips `innerHTML`, `outerHTML`, `textContent`, `v-html` (case-insensitive), prototype-polluting keys, and any string-valued `on*` attributes (e.g. `onclick: "alert(1)"`).
- **Prototype-Safe JSON Pointers**: `parseJsonPointer` and `applyDataModelUpdate` reject `__proto__`, `constructor`, and `prototype` segments anywhere in paths or payloads.
- **Cycle Protection**: Each rendered branch tracks a `visited` set of node IDs and terminates cleanly if an agent emits a cyclic `children` graph.
