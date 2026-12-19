# Implementation Plan: Modular Voice Support (`sidekick-voice`)

## Phase 1: Deepgram Flux Protocol Helpers & Web Audio Adapters
- [ ] Task: Types & Deepgram Flux Protocol Helpers (`types.ts`, `flux.ts`)
  - [ ] Sub-task: Write colocated unit tests (`flux.spec.ts`) for `buildDeepgramFluxUrl` (`ptt` `eot_threshold=1.0` vs `live` thresholds, zero JWT in URL), `buildDeepgramSubprotocols` (`['token', jwt]`), `createForceEndTurnMessage`, and `parseFluxMessage` (Red)
  - [ ] Sub-task: Implement `types.ts` and `flux.ts` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: SSR-Safe Audio Capture & Playback Queue (`audio.ts`)
  - [ ] Sub-task: Write colocated unit tests (`audio.spec.ts`) covering SSR guards, PCM16 capture + `MediaStreamTrack` stop, and playback queue `enqueue`/`flush`/`close` (Red)
  - [ ] Sub-task: Implement `audio.ts` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: `useSidekickVoice` Composable & Barrel Exports
- [ ] Task: `useSidekickVoice.ts` FSM, PTT, Live `EagerEOT` & Barge-In + `index.ts`
  - [ ] Sub-task: Write colocated unit tests (`useSidekickVoice.spec.ts`, `index.spec.ts`) covering ephemeral JWT `['token', jwt]` handshake, PTT (`eot_threshold=1.0` + `ForceEndTurn`), Live `EagerEndOfTurn` + `TurnResumed` abort, `EndOfTurn` reuse/finalization, `speaking` + native barge-in (`StartOfTurn` -> `flush()` + abort + `listening`), error/reset handling, and `onScopeDispose` teardown (Red)
  - [ ] Sub-task: Implement `useSidekickVoice.ts` and update `index.ts` barrel exports (Green)
  - [ ] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `cooper validate`) (Refactor)
- [ ] Task: Phase 2 Verification & Checkpoint
