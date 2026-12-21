# Implementation Plan: Deepgram Flux TTS Adapter (`flux-tts`)

## Phase 1: Deepgram `speak.v2` Protocol Helpers, Sentence Splitter & TTS Adapter (`tts.ts`)
- [ ] Task: Protocol Helpers, Sentence Splitter & `createDeepgramFluxTts` (`tts.ts`)
  - [ ] Sub-task: Write colocated unit tests (`tts.spec.ts`) covering `buildDeepgramTtsUrl` (`model`, `speed`, `expressivity`, token-param stripping), sentence-by-sentence streaming from `spoken` deltas before turn end, switching `model` (`flux-ross-en` <-> `flux-sharon-en`) between turns, instant barge-in `cancel()` (`flush()` + `Interrupt` + abort), and optional host-supplied `audioSource` (Red)
  - [ ] Sub-task: Implement `packages/voice/src/tts.ts` and export from `packages/voice/src/index.ts` (Green)
  - [ ] Sub-task: Refactor & verify >80% coverage (Refactor)
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: `useSidekickVoice` Integration, Docs & Playground Voice Toggle
- [ ] Task: Wire TTS into `useSidekickVoice`, Docs & `apps/playground`
  - [ ] Sub-task: Add integration tests in `useSidekickVoice.spec.ts` verifying PTT start, `stop()`, and `StartOfTurn` barge-in cancel active TTS and pending synthesis (Red -> Green)
  - [ ] Sub-task: Document direct browser `wss://api.deepgram.com/v2/speak` connection (`['token', jwt]`) + optional `audioSource` in `packages/voice/README.md`, root `README.md`, `docs/guide/voice.md`, and `docs/api/voice.md`
  - [ ] Sub-task: Add `flux-ross-en` / `flux-sharon-en` voice toggle and simulated TTS playback in `apps/playground/src/components/VoicePanel.vue`
  - [ ] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `npm run docs:build`, `cooper validate`)
- [ ] Task: Phase 2 Verification & Checkpoint
