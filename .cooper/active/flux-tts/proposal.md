# Track Proposal: Deepgram Flux TTS Adapter (`flux-tts`)

## Summary

Add a Deepgram Flux TTS (`speak.v2`) adapter to `@twoboots/sidekick-voice` so host applications can stream assistant `spoken` text deltas directly into audio playback sentence-by-sentence with low time-to-first-audio, per-turn voice switching (`flux-ross-en`, `flux-sharon-en`, etc.), `speed` and `expressivity` controls, and instant barge-in cancellation.

## Research Findings (`speak.v2`)

Deepgram's `/v2/speak` endpoint (`wss://api.deepgram.com/v2/speak`) supports direct browser WebSocket connections authenticated via the `['token', jwt]` subprotocol (reusing the same backend-minted ephemeral JWT pattern as Flux STT), accepts `model`, `speed` (`0.5`–`1.5`), and `expressivity` (`-2`–`2`), accepts `{ type: 'Speak', text }`, `{ type: 'Flush' }`, and `{ type: 'Interrupt' }` client messages, and streams binary `linear16` audio chunks back. Both `flux-ross-en` (Ross, Australian Male) and `flux-sharon-en` (Sharon, Australian Female) are valid Flux TTS v2 voice IDs.

## Scope

### In Scope
- Deepgram `speak.v2` URL/message helpers (`buildDeepgramTtsUrl`, `createSpeakMessage`, `createFlushMessage`, `createInterruptMessage`, `parseTtsServerMessage`) and incremental sentence splitter (`createSentenceSplitter`) in `packages/voice/src/tts.ts`.
- `createDeepgramFluxTts` / `useSidekickTts` adapter supporting:
  - Direct browser `wss://api.deepgram.com/v2/speak` WebSockets with `['token', jwt]` subprotocol via `getToken()`.
  - Optional `audioSource` override for hosts that prefer server-side synthesis.
  - Streaming `spoken` deltas sentence-by-sentence into `SidekickVoiceAudioPlayback` without waiting for `turn_end`.
  - Voice switching (`model`) between turns plus `speed` and `expressivity` passthrough.
  - Instant barge-in cancellation (`cancel()`): flushes playback queue, sends `{ type: 'Interrupt' }`, aborts pending synthesis, and clears buffered text.
- Integration with `useSidekickVoice`: optional `tts` wiring so `start('ptt')`, new turns, `stop()`, `reset()`, and Flux STT `StartOfTurn` barge-in automatically cancel active TTS playback and pending synthesis.
- Unit tests with fake WebSocket and fake `audioSource` in `packages/voice/src/tts.spec.ts` + integration tests in `useSidekickVoice.spec.ts`.
- Documentation updates in `packages/voice/README.md`, root `README.md`, `docs/guide/voice.md`, and `docs/api/voice.md`.
- Playground voice persona toggle (`flux-ross-en` vs `flux-sharon-en`) in `apps/playground/src/components/VoicePanel.vue`.

### Out of Scope
- Server-side Deepgram JWT minting endpoint (hosts implement `POST /voice/token`).
