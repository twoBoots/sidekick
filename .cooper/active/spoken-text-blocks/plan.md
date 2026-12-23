# Implementation Plan: `spoken-text-blocks`

## Phase 1: TDD Red Tests (`packages/vue/src/useSidekickClient.spec.ts`)
- [x] Add test: a turn streaming `spoken(..., final: true)`, `client_tool`, then `spoken(..., final: true)` on a single stream produces two `blocks` and joins `text` with `"\n\n"`.
- [x] Add test: the same across a `/tool-result` `text/event-stream` continuation produces two `blocks` and joins `text` with `"\n\n"`.
- [x] Add test: a single-block turn or deltas that never set `final: true` produce one block and unchanged `text`.

## Phase 2: Implementation (`packages/vue/src/useSidekickClient.ts`)
- [x] Add `readonly blocks: readonly string[]` to `SidekickTurn` and initialize `blocks: []` in `runTurn`.
- [x] Add `appendSpokenDelta` helper and use it in `case 'spoken':`.

## Phase 3: Docs & Full Verification
- [x] Document `SidekickTurn.blocks` and `final: true` per-block server contract in `docs/api/vue.md`, `docs/api/core.md`, and `docs/guide/architecture.md`.
- [x] Run `cooper validate`, `npm run format`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`, and `npm run docs:build`.
- [x] Commit, push branch `spoken-text-blocks`, and open PR closing `#20`.
