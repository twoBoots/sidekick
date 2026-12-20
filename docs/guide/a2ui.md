# A2UI v1.0 Surfaces

Sidekick implements the **A2UI v1.0** declarative JSON UI protocol. Agents stream structured component trees and data patches rendered strictly through host components. No raw HTML, CSS strings, or executable JS.

## Message Envelope (`A2UIMessageSchema`)

Every A2UI frame has `version: '1.0'` and one operation:

1. **`updateComponents`**: Upserts a flat list of component nodes (`id`, `component`, optional `children: string[]`, and serializable props) into `surfaceId`. Root nodes are inferred as nodes not referenced in any `children` array.
2. **`updateDataModel`**: Patches the surface `dataModel` at an **RFC 6901 JSON Pointer** `path`:
   - Omitted `path` or `'/'` replaces the root model (or clears to `{}` when `value === null`).
   - Nested paths auto-create missing intermediate objects and upsert `value`.
   - `value === null` deletes the target key.
3. **`deleteSurface`**: Deletes `surfaceId` from the active surfaces map.

### Data Bindings (`{ "@path": "/..." }`)

Component props reference `dataModel` values using `{ "@path": "/pointer/to/value" }`. When `updateDataModel` updates the model, `SidekickSurface.vue` re-resolves bound props without resending components.

```ts
import { applyDataModelUpdate } from '@twoboots/sidekick-core';

let dataModel: Record<string, unknown> = {};
dataModel = applyDataModelUpdate(dataModel, '/board/openCount', 12);
dataModel = applyDataModelUpdate(dataModel, '/board/staleBanner', true);
dataModel = applyDataModelUpdate(dataModel, '/board/staleBanner', null); // deleted
// dataModel === { board: { openCount: 12 } }
```

## Host Component Catalog

Use `defineA2UICatalog` in `@twoboots/sidekick-core` to declare your shared catalog manifest with Zod 4 prop schemas. Export schemas to the LLM with `toJSONSchemas()` and validate props with `validateProps()`:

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

Pass the matching Vue `Record<string, Component>` map to `SidekickSurface`:

```vue
<SidekickSurface :surface="surface" :catalog="vueCatalog">
  <template #fallback="{ node }">
    <div>Unsupported component: {{ node.component }}</div>
  </template>
</SidekickSurface>
```

## Security & Cycle Protection

- **Own-property catalog lookup**: `SidekickSurface.vue` checks `Object.hasOwn(catalog, node.component)`. Prototype keys (`constructor`, `toString`, `__proto__`) and unlisted names route to `#fallback` (or render nothing if `#fallback` is omitted).
- **Prop sanitisation (`sanitizeProps`)**: Strips `innerHTML`, `outerHTML`, `textContent`, `v-html` (case-insensitive), prototype keys, and string-valued `on*` attributes (e.g. `onclick: "alert(1)"`).
- **Prototype-safe pointers**: `parseJsonPointer` and `applyDataModelUpdate` reject `__proto__`, `constructor`, and `prototype` segments anywhere in paths or nested payload objects/arrays.
- **Cycle breaking**: Each rendered branch tracks a `visited` set of node IDs and stops recursion on cyclic `children` references.
