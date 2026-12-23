# Spec Delta: Vue Runtime (`vue-runtime`)

## Requirements

### + Requirement: Spoken Text Block Separation
The system SHALL track distinct spoken text blocks in `SidekickTurn.blocks` (`readonly string[]`) on `useSidekickClient`, starting a new block whenever a `spoken` event arrives after a `spoken` event with `final: true` in the same turn (including across `/tool-result` continuation streams), and SHALL keep `SidekickTurn.text` equal to `blocks.join('\n\n')`.

#### Scenario: Speaking before and after a client tool in the same turn
GIVEN a turn streams `spoken("Opening board.", final: true)`, a `client_tool`, and then `spoken("2 tasks visible.", final: true)`
WHEN `useSidekickClient` processes the turn (either on one held-open `/stream` or across a `/tool-result` continuation)
THEN `turn.blocks` equals `['Opening board.', '2 tasks visible.']`
AND `turn.text` equals `'Opening board.\n\n2 tasks visible.'`.

#### Scenario: Single block or deltas without final remain unchanged
GIVEN a turn streams multiple `spoken` deltas with `final: false` (never setting `final: true` or setting it only on the last delta)
WHEN `useSidekickClient` processes the turn
THEN all deltas concatenate into a single entry in `turn.blocks` and `turn.text` has no added line breaks.
