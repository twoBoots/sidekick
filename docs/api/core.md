# `@twoboots/sidekick-core` API Reference

Pure TypeScript and Zod 4 protocol contracts, client tool catalogs, A2UI v1.0 schemas and JSON Pointer helpers, SSE parser, and approval/mode schemas.

## Version

| Export                  | Type           | Value / Description          |
| :---------------------- | :------------- | :--------------------------- |
| `SIDEKICK_CORE_VERSION` | `const string` | Package version (`'0.1.0'`). |

## Modes, Scopes & Approval Tiers

| Export                       | Kind     | Description                                 |
| :--------------------------- | :------- | :------------------------------------------ |
| `SidekickModeSchema`         | Zod enum | `'command' \| 'conversation'`               |
| `SidekickMode`               | Type     | Inferred from `SidekickModeSchema`.         |
| `SidekickApprovalTierSchema` | Zod enum | `'read' \| 'confirm' \| 'explicit'`         |
| `SidekickApprovalTier`       | Type     | Inferred from `SidekickApprovalTierSchema`. |
| `SidekickToolScopeSchema`    | Zod enum | `'app' \| 'view'`                           |
| `SidekickToolScope`          | Type     | Inferred from `SidekickToolScopeSchema`.    |

## Client Tool Catalog

### `defineSidekickTools(definitionsInput)`

Defines a canonical, prototype-safe Sidekick client tool catalog backed by Zod 4 schemas. Rejects empty tool names and prototype-polluting names (`__proto__`, `constructor`, `prototype`).

Returns a `SidekickToolCatalog<TDefs>` with:

| Member                        | Signature                                                                | Description                                                                                                                           |
| :---------------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| `tools`                       | `SidekickToolDefinitionsMap<TDefs>`                                      | Frozen map of normalized tool definitions keyed by tool name.                                                                         |
| `definitions`                 | `SidekickToolDefinitionsMap<TDefs>`                                      | Alias for `tools`.                                                                                                                    |
| `get(name)`                   | `(name: string) => SidekickToolDefinition \| undefined`                  | Own-property lookup for a tool definition.                                                                                            |
| `list()`                      | `() => readonly SidekickToolDefinition[]`                                | Returns a shallow copy of all definitions in declaration order.                                                                       |
| `selectActive(activeNames)`   | `(activeNames: readonly string[]) => readonly SidekickToolDefinition[]`  | Intersects client-reported active tool names against the canonical catalog, deduplicating and dropping unknown keys.                  |
| `toJSONSchemas(activeNames?)` | `(activeNames?: readonly string[]) => readonly SidekickToolJSONSchema[]` | Serializes all or active tools to JSON Schema via `z.toJSONSchema()`.                                                                 |
| `validateArgs(name, rawArgs)` | `(name: string, rawArgs: unknown) => SidekickToolValidationResult`       | Validates raw arguments against the tool's Zod schema (`{ ok: true, data }` or `{ ok: false, error: 'unknown_tool' \| z.ZodError }`). |

#### Tool Catalog Types

| Export                                  | Description                                                                                    |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `SidekickToolConfig<TInput>`            | `{ description: string; scope: SidekickToolScope; tier: SidekickApprovalTier; input: TInput }` |
| `SidekickToolDefinition<TInput, TName>` | `SidekickToolConfig<TInput> & { readonly name: TName }`                                        |
| `SidekickToolInput<T>`                  | `z.infer<T['input']>`                                                                          |
| `SidekickToolJSONSchema`                | `{ name, description, scope, tier, parameters }`                                               |
| `SidekickToolValidationResult<T>`       | Discriminated result returned by `validateArgs`.                                               |
| `SidekickToolRecord`                    | `Record<string, SidekickToolConfig>`                                                           |
| `SidekickToolDefinitionsMap<TDefs>`     | Mapped readonly record of `SidekickToolDefinition` entries.                                    |
| `SidekickToolCatalog<TDefs>`            | Catalog interface returned by `defineSidekickTools`.                                           |

## A2UI v1.0 Protocol & Catalog

### Functions

| Export                                     | Signature                                                                                                | Description                                                                                                                                         |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defineA2UICatalog(entries)`               | `(entries: Record<string, A2UICatalogInputEntry>) => A2UICatalogManifest`                                | Defines a prototype-safe A2UI component catalog with optional Zod 4 prop schemas (`has`, `get`, `list`, `validateProps`, `toJSONSchemas`).          |
| `isDataBinding(value)`                     | `(value: unknown) => value is A2UIDataBinding`                                                           | Type guard checking whether `value` matches `{ "@path": "/..." }`.                                                                                  |
| `parseJsonPointer(pointer)`                | `(pointer: string) => string[]`                                                                          | Parses an RFC 6901 JSON Pointer starting with `/`, unescaping `~1`/`~0` and rejecting prototype-polluting segments.                                 |
| `resolveJsonPointer(root, pointer)`        | `(root: unknown, pointer: string) => unknown`                                                            | Safely resolves an RFC 6901 JSON Pointer against `root` without prototype traversal.                                                                |
| `applyDataModelUpdate(model, path, value)` | `(model: Record<string, unknown>, path: string \| undefined, value: unknown) => Record<string, unknown>` | Immutably updates `model` at `path`: replaces root when `path` is omitted or `'/'`, upserts nested objects, and deletes keys when `value === null`. |

### A2UI Schemas & Types

| Schema                       | Type                   | Description                                                                                             |
| :--------------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------ |
| `A2UIDataBindingSchema`      | `A2UIDataBinding`      | Strict `{ '@path': string }` starting with `/`.                                                         |
| `A2UIComponentNodeSchema`    | `A2UIComponentNode`    | `{ id: string, component: string, children?: string[], ...props }`.                                     |
| `A2UIUpdateComponentsSchema` | `A2UIUpdateComponents` | `{ surfaceId: string, components: A2UIComponentNode[] }`.                                               |
| `A2UIUpdateDataModelSchema`  | `A2UIUpdateDataModel`  | `{ surfaceId: string, path?: string, value: unknown }`.                                                 |
| `A2UIDeleteSurfaceSchema`    | `A2UIDeleteSurface`    | `{ surfaceId: string }`.                                                                                |
| `A2UIMessageSchema`          | `A2UIMessage`          | Strict union of `version: '1.0'` with one of `updateComponents`, `updateDataModel`, or `deleteSurface`. |

Additional catalog types: `A2UICatalogComponentDefinition`, `A2UICatalogComponentJSONSchema`, `A2UICatalogEntryConfig`, `A2UICatalogInputEntry`, `A2UICatalogManifest`, `A2UICatalogPropValidationResult`.

## SSE Events & HTTP Envelopes

### Event Schemas & Types

| Schema                              | Type                          | `type` Discriminator | Payload Highlights                                                                               |
| :---------------------------------- | :---------------------------- | :------------------- | :----------------------------------------------------------------------------------------------- |
| `SidekickTurnStartEventSchema`      | `SidekickTurnStartEvent`      | `'turn_start'`       | `turnId`, `sessionId?`, `mode`                                                                   |
| `SidekickSpokenEventSchema`         | `SidekickSpokenEvent`         | `'spoken'`           | `turnId`, `delta`, `final`                                                                       |
| `SidekickA2UIEventSchema`           | `SidekickA2UIEvent`           | `'a2ui'`             | `turnId`, `message` (`A2UIMessage`)                                                              |
| `SidekickClientToolEventSchema`     | `SidekickClientToolEvent`     | `'client_tool'`      | `turnId`, `callId`, `toolName`, `args`, `expectResult?`                                          |
| `SidekickInvalidateEventSchema`     | `SidekickInvalidateEvent`     | `'invalidate'`       | `turnId`, `keys`                                                                                 |
| `SidekickActionRequiredEventSchema` | `SidekickActionRequiredEvent` | `'action_required'`  | `turnId`, `actionId`, `tier`, `title`, `summary`, `details?`, `confirmationPhrase?`, `expiresAt` |
| `SidekickTurnEndEventSchema`        | `SidekickTurnEndEvent`        | `'turn_end'`         | `turnId`, `finishReason` (`'stop' \| 'action_pending' \| 'cancelled'`)                           |
| `SidekickErrorEventSchema`          | `SidekickErrorEvent`          | `'error'`            | `turnId?`, `code`, `message`, `retryable`                                                        |
| `SidekickEventSchema`               | `SidekickEvent`               | —                    | Discriminated union of all 8 event schemas above.                                                |

Supporting enums: `SidekickActionRequiredTierSchema` / `SidekickActionRequiredTier` (`'confirm' | 'explicit'`), `SidekickFinishReasonSchema` / `SidekickFinishReason` (`'stop' | 'action_pending' | 'cancelled'`).

### Request & Response Envelopes

| Schema                            | Type                        | Endpoint            | Description                                                 |
| :-------------------------------- | :-------------------------- | :------------------ | :---------------------------------------------------------- |
| `SidekickStreamRequestSchema`     | `SidekickStreamRequest`     | `POST /stream`      | `{ mode, sessionId?, turnId, input, activeTools, context }` |
| `SidekickActionRequestSchema`     | `SidekickActionRequest`     | `POST /action`      | `{ actionId, confirmed, confirmationInput?, sessionId? }`   |
| `SidekickActionStatusSchema`      | `SidekickActionStatus`      | —                   | `'completed' \| 'rejected' \| 'failed'`                     |
| `SidekickActionResponseSchema`    | `SidekickActionResponse`    | `POST /action`      | `{ actionId, status, message?, result?, invalidate? }`      |
| `SidekickToolResultRequestSchema` | `SidekickToolResultRequest` | `POST /tool-result` | `{ turnId, callId, sessionId?, result?, error? }`           |

## Incremental SSE Parser

| Export                      | Signature / Shape                                                                        | Description                                                                                                                                                                                        |
| :-------------------------- | :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createSSEParser(onResult)` | `(onResult: (result: SidekickSSEParseResult) => void) => SidekickSSEParser`              | Stateful line-buffered parser decoding UTF-8 chunks, normalizing `\r\n`/`\r`/`\n`, skipping comments/keep-alives, joining multi-line `data:` fields, and validating against `SidekickEventSchema`. |
| `parseSSEStream(stream)`    | `(stream: ReadableStream<Uint8Array>) => AsyncGenerator<SidekickSSEParseResult>`         | Async generator yielding validated `SidekickSSEParseResult` frames from a fetch `ReadableStream`.                                                                                                  |
| `SidekickSSEParser`         | `{ feed(chunk: Uint8Array \| string): void; flush(): void }`                             | Parser controller interface.                                                                                                                                                                       |
| `SidekickSSEParseResult`    | `{ ok: true; event; id?; eventName? } \| { ok: false; rawData; error; id?; eventName? }` | Frame parse result union.                                                                                                                                                                          |
