# Implementation Plan: Modular Voice Support (`sidekick-voice`)

## Phase 1: Deepgram Flux Protocol Helpers & Web Audio Adapters
- [x] Task: Types & Deepgram Flux Protocol Helpers (`types.ts`, `flux.ts`) (f94269d)
  - [x] Sub-task: Write colocated unit tests (`flux.spec.ts`) for `buildDeepgramFluxUrl` (`ptt` `eot_threshold=1.0` vs `live` thresholds, zero JWT in URL), `buildDeepgramSubprotocols` (`['token', jwt]`), `createForceEndTurnMessage`, and `parseFluxMessage` (Red)
  - [x] Sub-task: Implement `types.ts` and `flux.ts` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: SSR-Safe Audio Capture & Playback Queue (`audio.ts`) (f94269d)
  - [x] Sub-task: Write colocated unit tests (`audio.spec.ts`) covering SSR guards, PCM16 capture + `MediaStreamTrack` stop, and playback queue `enqueue`/`flush`/`close` (Red)
  - [x] Sub-task: Implement `audio.ts` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: Phase 1 Verification & Checkpoint

## Phase 2: `useSidekickVoice` Composable & Barrel Exports
- [x] Task: `useSidekickVoice.ts` FSM, PTT, Live `EagerEOT` & Barge-In + `index.ts` (df7473e)
  - [x] Sub-task: Write colocated unit tests (`useSidekickVoice.spec.ts`, `index.spec.ts`) covering ephemeral JWT `['token', jwt]` handshake, PTT (`eot_threshold=1.0` + `ForceEndTurn`), Live `EagerEndOfTurn` + `TurnResumed` abort, `EndOfTurn` reuse/finalization, `speaking` + native barge-in (`StartOfTurn` -> `flush()` + abort + `listening`), error/reset handling, and `onScopeDispose` teardown (Red)
  - [x] Sub-task: Implement `useSidekickVoice.ts` and update `index.ts` barrel exports (Green)
  - [x] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `cooper validate`) (Refactor)
- [x] Task: Phase 2 Verification & Checkpoint
