# Spec Delta: Core Protocol (`@twoboots/sidekick-core`)

## Requirements

### + Requirement: Shared Tool Catalog Contracts
+ The system SHALL define shared client tools via `defineSidekickTools` with Zod 4 input schemas, explicit scope (`app` or `view`), and approval tier (`read`, `confirm`, or `explicit`), resolving canonical tool definitions and generating JSON Schemas exclusively on the backend via `z.toJSONSchema()`.

#### Scenario: Backend intersects active client tool names
+ GIVEN a host application defines client tools using `defineSidekickTools`
+ WHEN the backend receives an incoming list of active tool names from the client
+ THEN unknown tool names are ignored
+ AND canonical Zod 4 definitions are resolved exclusively from the server-side catalog
+ AND JSON Schemas are generated server-side via `z.toJSONSchema()`.

### + Requirement: Unified SSE Event Protocol
+ The system SHALL validate all Server-Sent Events for both `command` and `conversation` modes against `SidekickEventSchema` as a discriminated union keyed on `type`.

#### Scenario: Parsing discriminated SSE event frames
+ GIVEN a streaming response over Server-Sent Events
+ WHEN each event payload is parsed against `SidekickEventSchema`
+ THEN valid `turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, and `error` frames are accepted
+ AND malformed frames are rejected with a structured error.

### + Requirement: A2UI Declarative Surface & Catalog Schemas
+ The system SHALL represent declarative UI updates (`updateComponents`, `updateDataModel`, `deleteSurface`) strictly as structured component node graphs and reactive `{ $bind: string }` data bindings without raw HTML or executable script payloads.

#### Scenario: Validating an A2UI surface update
+ GIVEN an `a2ui` event carrying `updateComponents` or `updateDataModel`
+ WHEN validated by `@twoboots/sidekick-core`
+ THEN every component node requires `id`, `component`, and serializable `props`
+ AND data bindings conform to `{ $bind: string }`.

### + Requirement: Deterministic 3-Tier Approval Contracts
+ The system SHALL classify every tool or action under `read`, `confirm`, or `explicit` and emit structured `action_required` payloads for `confirm` and `explicit` actions so execution proceeds deterministically via `/action` rather than re-prompting the LLM.

#### Scenario: Emitting an approval request for a mutating action
+ GIVEN an action with approval tier `confirm` or `explicit`
+ WHEN an `action_required` event is emitted
+ THEN it includes a server-issued `actionId`, `tier`, `title`, `summary`, `expiresAt`, and optional `confirmationPhrase`.
