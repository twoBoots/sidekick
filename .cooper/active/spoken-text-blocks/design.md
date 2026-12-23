# Design: Keep Text Blocks Apart (`spoken-text-blocks`)

## `SidekickTurn` Shape (`packages/vue/src/useSidekickClient.ts`)
Add `readonly blocks: readonly string[];` to `SidekickTurn`, initialized to `[]` in `runTurn`.

## Block Accumulation Helper
```ts
function appendSpokenDelta(turn: SidekickTurn, delta: string, final: boolean): SidekickTurn {
  if (delta.length === 0 && (turn.blocks.length === 0 || turn.final)) {
    return {
      ...turn,
      final,
    };
  }

  const nextBlocks =
    turn.blocks.length === 0 || turn.final
      ? [...turn.blocks, delta]
      : [...turn.blocks.slice(0, -1), `${turn.blocks[turn.blocks.length - 1]}${delta}`];

  return {
    ...turn,
    blocks: nextBlocks,
    text: nextBlocks.join('\n\n'),
    final,
  };
}
```
- Single-block turns (including streams that never set `final: true`) accumulate into `blocks[0]`, with `text === blocks[0]`.
- Empty trailing `spoken("", final: true)` closes the current block without adding a blank block.
- Any subsequent non-empty `spoken` delta after `final: true` (whether on the same `/stream` or on a `/tool-result` continuation) starts a new block, and `text` joins all blocks with `"\n\n"`.
