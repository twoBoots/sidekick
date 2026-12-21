# Technical Design: Deepgram Flux TTS Adapter (`flux-tts`)

## Module Design (`packages/voice/src/tts.ts`)

1. **Protocol Helpers**:
   - `DEFAULT_DEEPGRAM_TTS_URL = 'wss://api.deepgram.com/v2/speak'`
   - `DEFAULT_DEEPGRAM_TTS_MODEL = 'flux-ross-en'`
   - `DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE = 24000`
   - `buildDeepgramTtsUrl(options)`: validates `speed` (`0.5`–`1.5`), `expressivity` (integer `-2`–`2`), and `sampleRate` (`> 0`); strips forbidden token query params (`token`, `jwt`, `access_token`, `authorization`); sets `model`, `encoding`, `sample_rate`, and optional `speed` / `expressivity`.
   - `createSpeakMessage(text)`, `createFlushMessage()`, `createInterruptMessage()`, `createCloseMessage()`, and non-throwing `parseTtsServerMessage(raw)`.

2. **Incremental Sentence Splitter (`createSentenceSplitter`)**:
   - Accumulates streamed `spoken` deltas.
   - Emits a sentence immediately whenever `.`, `!`, or `?` is followed by whitespace (or on newline boundaries), so synthesis begins on the first complete sentence without waiting for the full turn.
   - `flush()` emits any remaining trimmed buffer; `reset()` discards buffered text on barge-in.

3. **`createDeepgramFluxTts(options)`**:
   - Direct `speak.v2` WebSocket transport (default): authenticates via `await options.getToken()` and `wsFactory(url, buildDeepgramSubprotocols(jwt))`. Streams `{ type: 'Speak', text }` + `{ type: 'Flush' }` per sentence; pipes binary `ArrayBuffer` (or `Blob.arrayBuffer()`) frames directly into `audioPlayback.enqueue(chunk)`.
   - Optional `audioSource` transport: if `options.audioSource` is provided, calls `audioSource(sentence, { model, speed, expressivity, signal })` and pipes yielded chunks into `audioPlayback.enqueue(chunk)`.
   - **Voice switching (`setModel` / per-call `model`)**: tracks `connectedModel`. When `model` changes between turns, cleanly closes the previous `speak.v2` socket so the next utterance opens with the new `model` query parameter.
   - **Barge-in (`cancel()`)**: increments `generation`, resets the sentence splitter, clears queued sentences, calls `audioPlayback.flush()`, sends `{ type: 'Interrupt' }` on an open socket, and aborts active `AbortController`s.

4. **`useSidekickVoice` Wiring**:
   - `UseSidekickVoiceOptions` gains optional `tts?: DeepgramFluxTtsOptions | DeepgramFluxTtsController`.
   - `SidekickVoiceController` gains `pushSpokenDelta(delta, options?)`, `flushSpoken()`, `setTtsModel(model)`, and `cancelTts()`.
   - `start('ptt')`, `StartOfTurn` barge-in, `TurnResumed`, `stop()`, and `reset()` invoke `cancelTts()` automatically.

5. **Playground Toggle (`apps/playground/src/components/VoicePanel.vue`)**:
   - Adds a voice persona selector (`flux-ross-en` / `flux-sharon-en`) wired to `setTtsModel` and a simulated `speak.v2` TTS preview demonstrating sentence-by-sentence streaming and barge-in cancellation.

## Reuse check
- Reuses `buildDeepgramSubprotocols` from `packages/voice/src/flux.ts`, `createBrowserAudioPlayback` from `packages/voice/src/audio.ts`, and `SidekickVoiceWebSocket` / `SidekickVoiceAudioPlayback` / `SidekickVoiceToken` from `packages/voice/src/types.ts`. Zero new dependencies required.
