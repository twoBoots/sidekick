# Proposal: Keep Text Blocks Apart When a Turn Speaks Around a Client Tool

## Problem
`useSidekickClient` currently concatenates every `spoken` event delta directly onto `turn.text` (`turn.text + event.delta`). When a model emits text before a `client_tool` (or before a `/tool-result` continuation) and then speaks again in the same turn, the two blocks run together with no whitespace or paragraph break even though the server marks the end of each block with `final: true`.

## Proposed Change
1. **`@twoboots/sidekick-vue` (`useSidekickClient`)**:
   - Add `readonly blocks: readonly string[]` to `SidekickTurn`.
   - When a `spoken` event arrives after a previous `spoken` event with `final: true` in the same turn, start a new entry in `turn.blocks` instead of appending to the last entry.
   - Keep `turn.text` computed as `turn.blocks.join('\n\n')` so existing hosts render readable paragraph breaks without changes, while hosts that interleave cards or tool status can render `turn.blocks` directly.
   - Preserve single-block turns and turns whose `spoken` deltas never set `final: true` unchanged.
2. **Docs (`docs/`)**:
   - Document `SidekickTurn.blocks` and `SidekickTurn.text` joining in `docs/api/vue.md`.
   - Document in `docs/guide/architecture.md` and `docs/api/core.md` that servers should send `final: true` at the end of every spoken text block, not only the last one.
