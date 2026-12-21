# Capability Spec: Core Protocol (`@twoboots/sidekick-core`)

## Requirements

### Requirement: Shared Tool Catalog Contracts
The system SHALL define shared client tools via `defineSidekickTools` with Zod 4 input schemas, explicit scope (`app` or `view`), and approval tier (`read`, `confirm`, or `explicit`), resolving canonical tool definitions and generating JSON Schemas exclusively via server-side catalog lookup (`selectActive` and `toJSONSchemas` using `z.toJSONSchema()`).

#### Scenario: Backend intersects active client tool names safely
GIVEN a host application defines client tools using `defineSidekickTools`
WHEN `selectActive` or `toJSONSchemas` is called with a client-provided list containing valid, duplicate, unknown, and prototype-property names (`__proto__`, `constructor`)
THEN unknown and prototype-property names are ignored
AND duplicate valid names are deduplicated
AND JSON Schemas are generated from the canonical Zod 4 input schemas via `z.toJSONSchema()`.

#### Scenario: Validating tool arguments at runtime
GIVEN a tool registered in a `defineSidekickTools` catalog
WHEN `validateArgs(name, rawArgs)` is invoked with valid or invalid arguments
THEN valid arguments return `{ ok: true, data }` with parsed values
AND invalid arguments or unknown tool names return `{ ok: false, error }` without throwing.

### Requirement: Unified SSE Event Protocol & Envelopes
The system SHALL validate all Server-Sent Events for both `command` and `conversation` modes against `SidekickEventSchema` as a discriminated union keyed on `type`, and validate stream, action, and tool-result request/response envelopes.

#### Scenario: Parsing discriminated SSE event frames
GIVEN a streaming response over Server-Sent Events
WHEN each event payload is parsed against `SidekickEventSchema`
THEN valid `turn_start`, `spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`, `turn_end`, and `error` frames are accepted
AND malformed frames are rejected with a structured error.

#### Scenario: Incremental SSE stream parsing across chunk boundaries
GIVEN a `ReadableStream<Uint8Array>` containing SSE frames split arbitrarily across byte chunks (including multi-byte UTF-8, `\r\n` endings, comment lines, and multi-line `data:` payloads)
WHEN consumed via `parseSSEStream`
THEN every complete frame is decoded and validated in order
AND malformed JSON or schema-invalid frames yield `{ ok: false, rawData, error }` without terminating subsequent valid frames.

### Requirement: A2UI v1.0 Declarative Surface & RFC 6901 Data Model Operations
The system SHALL implement A2UI v1.0 declarative UI updates (`version: "1.0"`, `updateComponents`, `updateDataModel`, and `deleteSurface`) with flat serializable component properties, `{ "@path": string }` RFC 6901 data bindings, and pure JSON Pointer upsert and `value: null` delete helpers that reject prototype-polluting path segments.

#### Scenario: Upserting and deleting values in a surface data model
GIVEN an existing surface data model object
WHEN `applyDataModelUpdate` is called with a nested JSON Pointer path and a non-null value
THEN missing intermediate objects are created and the value is set immutably
AND when called with `value: null`, the target key is removed
AND when called with a prototype-polluting segment (`__proto__`, `constructor`, `prototype`), an error is thrown without mutating the model.

### Requirement: Deterministic 3-Tier Approval Contracts
The system SHALL classify every tool or action under `read`, `confirm`, or `explicit`, emit structured `action_required` payloads for `confirm` and `explicit` actions, and validate deterministic `/action` request and response envelopes.

#### Scenario: Validating deterministic action execution payloads
GIVEN a `confirm` or `explicit` `action_required` event with `actionId`, `tier`, `title`, `summary`, `expiresAt`, and optional `confirmationPhrase`
WHEN a client submits a `SidekickActionRequestSchema` payload to `/action`
THEN the schema validates `actionId`, `confirmed`, and optional `confirmationInput`, and `SidekickActionResponseSchema` validates execution status and optional `invalidate` cache keys.

### Requirement: Optional Active Tools on Tool-Result Envelope
The system SHALL allow `SidekickToolResultRequestSchema` to carry an optional `activeTools: string[]` field so clients can report mounted tool names after a client tool executes while preserving backwards compatibility with payloads that omit `activeTools`.

#### Scenario: Parsing tool-result requests with and without activeTools
GIVEN a `POST /tool-result` payload parsed with `SidekickToolResultRequestSchema`
WHEN `activeTools` is omitted
THEN the payload parses cleanly without `activeTools`
AND when `activeTools` is provided as an array of strings, it is preserved on the parsed result.
