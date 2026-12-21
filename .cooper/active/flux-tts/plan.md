# Implementation Plan: Deepgram Flux TTS Adapter (`flux-tts`)

## Phase 1: Deepgram `speak.v2` Protocol Helpers, Sentence Splitter & TTS Adapter (`tts.ts`)
- [x] Task: Protocol Helpers, Sentence Splitter & `createDeepgramFluxTts` (`tts.ts`) (e1e4086)
  - [x] Sub-task: Write colocated unit tests (`tts.spec.ts`) covering `buildDeepgramTtsUrl` (`model`, `speed`, `expressivity`, token-param stripping), sentence-by-sentence streaming from `spoken` deltas before turn end, switching `model` (`flux-ross-en` <-> `flux-sharon-en`) between turns, instant barge-in `cancel()` (`flush()` + `Interrupt` + abort), and optional host-supplied `audioSource` (Red)
  - [x] Sub-task: Implement `packages/voice/src/tts.ts` and export from `packages/voice/src/index.ts` (Green)
  - [x] Sub-task: Refactor & verify >80% coverage (Refactor)
- [x] Task: Phase 1 Verification & Checkpoint

## Phase 2: `useSidekickVoice` Integration, Docs & Playground Voice Toggle
- [x] Task: Wire TTS into `useSidekickVoice`, Docs & `apps/playground` (617091f)
  - [x] Sub-task: Add integration tests in `useSidekickVoice.spec.ts` verifying PTT start, `stop()`, and `StartOfTurn` barge-in cancel active TTS and pending synthesis (Red -> Green)
  - [x] Sub-task: Document direct browser `wss://api.deepgram.com/v2/speak` connection (`['token', jwt]`) + optional `audioSource` in `packages/voice/README.md`, root `README.md`, `docs/guide/voice.md`, and `docs/api/voice.md`
  - [x] Sub-task: Add `flux-ross-en` / `flux-sharon-en` voice toggle and simulated TTS playback in `apps/playground/src/components/VoicePanel.vue`
  - [x] Sub-task: Run full workspace verification (`lint`, `format:check`, `typecheck`, `CI=true npm test` >80% coverage, `npm run build`, `npm run docs:build`, `cooper validate`)
- [x] Task: Phase 2 Verification & Checkpoint
