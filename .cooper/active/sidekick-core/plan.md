# Implementation Plan: Core Protocol & Contracts (`sidekick-core`)

## Phase 1: Modes, Approval Tiers & Shared Tool Catalog (`defineSidekickTools`)
- [ ] Task: Interaction Modes, Approval Tiers & Tool Scope Schemas (`modes.ts`)
  - [ ] Sub-task: Write colocated unit tests (`modes.spec.ts`) for `SidekickModeSchema`, `SidekickApprovalTierSchema`, and `SidekickToolScopeSchema` (Red)
  - [ ] Sub-task: Implement `modes.ts` with Zod 4 schemas and inferred types (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Shared Tool Catalog (`tools.ts`)
  - [ ] Sub-task: Write colocated unit tests (`tools.spec.ts`) for `defineSidekickTools`, `selectActive` (including unknown/duplicate/prototype-key filtering), `toJSONSchemas` (`z.toJSONSchema()`), and `validateArgs` (Red)
  - [ ] Sub-task: Implement `tools.ts` with full TypeScript inference and prototype-safe lookups (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: A2UI v1.0 Schemas & RFC 6901 JSON Pointer Utilities
- [ ] Task: A2UI v1.0 Message, Component Node & Catalog Schemas (`a2ui.ts`)
  - [ ] Sub-task: Write colocated unit tests (`a2ui.spec.ts`) covering `version: "1.0"`, `updateComponents`, `updateDataModel`, `deleteSurface`, `{ "@path": string }` bindings, `resolveJsonPointer`, and `applyDataModelUpdate` (upsert, root replacement, `value: null` delete, RFC 6901 `~0`/`~1` unescaping, prototype-pollution rejection) (Red)
  - [ ] Sub-task: Implement `a2ui.ts` schemas and immutable RFC 6901 helpers (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 2 Verification & Checkpoint

## Phase 3: Unified SSE Event Protocol, Envelopes & Incremental Parser
- [ ] Task: Unified SSE Event & Request/Response Envelopes (`events.ts`)
  - [ ] Sub-task: Write colocated unit tests (`events.spec.ts`) covering all 8 `SidekickEventSchema` variants (`turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, `error`) plus stream, action, and tool-result envelopes (Red)
  - [ ] Sub-task: Implement `events.ts` with Zod 4 discriminated unions and inferred types (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Incremental SSE Stream Parser (`sse.ts`) & Barrel Exports (`index.ts`)
  - [ ] Sub-task: Write colocated unit tests (`sse.spec.ts`) covering split UTF-8 byte chunks, `\r\n`/`\n` line endings, comment lines, multi-line `data:` concatenation, malformed JSON recovery, and schema-error reporting (Red)
  - [ ] Sub-task: Implement `createSSEParser` and `parseSSEStream` in `sse.ts`, and re-export all public APIs from `index.ts` (Green)
  - [ ] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `cooper validate`) (Refactor)
- [ ] Task: Phase 3 Verification & Checkpoint
