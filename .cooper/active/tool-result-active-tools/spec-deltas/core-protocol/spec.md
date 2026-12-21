# Spec Delta: Core Protocol (`core-protocol`)

## Requirements

### + Requirement: Optional Active Tools on Tool-Result Envelope
The system SHALL allow `SidekickToolResultRequestSchema` to carry an optional `activeTools: string[]` field so clients can report mounted tool names after a client tool executes while preserving backwards compatibility with payloads that omit `activeTools`.

#### Scenario: Parsing tool-result requests with and without activeTools
GIVEN a `POST /tool-result` payload parsed with `SidekickToolResultRequestSchema`
WHEN `activeTools` is omitted
THEN the payload parses cleanly without `activeTools`
AND when `activeTools` is provided as an array of strings, it is preserved on the parsed result.
