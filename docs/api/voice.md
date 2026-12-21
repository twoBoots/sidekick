# `@twoboots/sidekick-voice` API Reference

Optional Deepgram Flux STT/TTS composable, URL/subprotocol builders, message parser, and SSR-safe browser Web Audio capture & playback adapters.

## Version

| Export                   | Type           | Value                        |
| :----------------------- | :------------- | :--------------------------- |
| `SIDEKICK_VOICE_VERSION` | `const string` | Package version (`'0.2.0'`). |

## `useSidekickVoice(options)`

Vue 3.5+ composable managing a Deepgram Flux WebSocket session in `'ptt'` or `'live'` mode with `onScopeDispose` teardown.

### `UseSidekickVoiceOptions`

| Option              | Type                                                                                     | Required | Description                                                                               |
| :------------------ | :--------------------------------------------------------------------------------------- | :------- | :---------------------------------------------------------------------------------------- |
| `getToken`          | `() => Promise<SidekickVoiceToken>`                                                      | Yes      | Fetches a short-lived ephemeral JWT (`{ jwt, expiresAt? }`) from your backend.            |
| `onTranscript`      | `(transcript: string, context: SidekickVoiceTranscriptContext) => Promise<void> \| void` | No       | Runs on `EagerEndOfTurn` (`eager: true` in `live` mode) and `EndOfTurn` (`eager: false`). |
| `onBargeIn`         | `() => void`                                                                             | No       | Runs when `StartOfTurn` interrupts playback in `'live'` mode.                             |
| `onError`           | `(error: Error) => void`                                                                 | No       | Runs on token, WebSocket, audio, or `onTranscript` errors.                                |
| `fluxUrl`           | `string`                                                                                 | No       | Deepgram Flux WebSocket base URL (default: `DEFAULT_DEEPGRAM_FLUX_URL`).                  |
| `model`             | `string`                                                                                 | No       | Flux model (default: `'flux-general-en'`).                                                |
| `encoding`          | `string`                                                                                 | No       | Audio encoding (default: `'linear16'`).                                                   |
| `sampleRate`        | `number`                                                                                 | No       | Sample rate in Hz (default: `16000`).                                                     |
| `eotThreshold`      | `number`                                                                                 | No       | End-of-turn confidence threshold in `'live'` mode (default: `0.7`).                       |
| `eagerEotThreshold` | `number`                                                                                 | No       | Eager end-of-turn threshold in `'live'` mode (default: `0.5`).                            |
| `eotTimeoutMs`      | `number`                                                                                 | No       | Optional Flux `eot_timeout_ms` query parameter.                                           |
| `wsFactory`         | `SidekickVoiceWebSocketFactory`                                                          | No       | Custom WebSocket factory (default: global `WebSocket`).                                   |
| `audioCapture`      | `SidekickVoiceAudioCapture`                                                              | No       | Custom mic capture adapter (default: `createBrowserAudioCapture`).                        |
| `audioPlayback`     | `SidekickVoiceAudioPlayback`                                                             | No       | Custom playback queue (default: `createBrowserAudioPlayback`).                            |
| `tts`               | `DeepgramFluxTtsOptions \| DeepgramFluxTtsController`                                    | No       | Configures Deepgram Flux TTS (`speak.v2`) streaming and automatic barge-in cancellation.  |

### `SidekickVoiceController` Return Surface

| Member                | Type                                                                     | Description                                                                                             |
| :-------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `state`               | `Ref<SidekickVoiceState>`                                                | `'idle' \| 'connecting' \| 'listening' \| 'processing' \| 'speaking' \| 'error'`                        |
| `mode`                | `Ref<SidekickVoiceMode \| null>`                                         | Active mode (`'ptt' \| 'live' \| null`).                                                                |
| `interimTranscript`   | `Ref<string>`                                                            | Live partial transcript updated on `StartOfTurn`, `Update`, `EagerEndOfTurn`, and `TurnResumed`.        |
| `finalTranscript`     | `Ref<string>`                                                            | Most recent finalised `EndOfTurn` transcript.                                                           |
| `conversationHistory` | `ShallowRef<readonly string[]>`                                          | Ordered finalised transcripts accumulated during `'live'` mode.                                         |
| `lastError`           | `ShallowRef<Error \| null>`                                              | Latest runtime error.                                                                                   |
| `isSupported`         | `ComputedRef<boolean>`                                                   | Whether WebSocket and audio capture (or injected adapters) are available.                               |
| `start(mode)`         | `(mode: SidekickVoiceMode) => Promise<void>`                             | Fetches ephemeral JWT, connects via `['token', jwt]`, and starts audio capture.                         |
| `releasePTT()`        | `() => void`                                                             | Stops capture, sends `ForceEndTurn`, and transitions to `'processing'` when in `'ptt'` + `'listening'`. |
| `speak(chunks)`       | `(chunks: AsyncIterable<ArrayBuffer> \| ArrayBuffer[]) => Promise<void>` | Streams PCM16 audio chunks to `audioPlayback`, transitioning to `'speaking'`.                           |
| `pushSpokenDelta`     | `(delta: string, options?: DeepgramFluxTtsPushOptions) => Promise<void>` | Streams `spoken` text deltas into Flux TTS sentence-by-sentence.                                        |
| `flushSpoken()`       | `() => Promise<void>`                                                    | Flushes any trailing buffered text in the TTS sentence splitter to synthesis.                           |
| `setTtsModel(model)`  | `(model: string) => void`                                                | Switches the active TTS voice model (for example `'flux-ross-en'` or `'flux-sharon-en'`).               |
| `cancelTts()`         | `() => void`                                                             | Flushes playback, sends `Interrupt` on an open TTS socket, and aborts pending synthesis.                |
| `stop()`              | `() => Promise<void>`                                                    | Aborts active turns/playback, closes sockets & mic, and resets state to `'idle'`.                       |
| `reset()`             | `() => void`                                                             | Stops active sessions and clears transcripts, `conversationHistory`, and `lastError`.                   |

## `createDeepgramFluxTts(options)`

Creates a Deepgram Flux TTS (`speak.v2`) streaming adapter. By default, browsers connect directly to `wss://api.deepgram.com/v2/speak` using `['token', jwt]` subprotocol authentication via `getToken()`. Hosts synthesising audio server-side can pass `audioSource` instead.

### `DeepgramFluxTtsOptions`

| Option             | Type                                | Required | Description                                                                             |
| :----------------- | :---------------------------------- | :------- | :-------------------------------------------------------------------------------------- |
| `getToken`         | `() => Promise<SidekickVoiceToken>` | No*      | Fetches an ephemeral JWT (`{ jwt, expiresAt? }`). Required unless `audioSource` is set. |
| `model`            | `string`                            | No       | Flux TTS voice ID (default: `'flux-ross-en'`).                                          |
| `speed`            | `number`                            | No       | Speaking rate between `0.5` and `1.5`.                                                  |
| `expressivity`     | `number`                            | No       | Integer expressivity adjustment between `-2` and `2`.                                   |
| `ttsUrl`           | `string`                            | No       | Deepgram TTS WebSocket base URL (default: `DEFAULT_DEEPGRAM_TTS_URL`).                  |
| `encoding`         | `string`                            | No       | Audio encoding (default: `'linear16'`).                                                 |
| `sampleRate`       | `number`                            | No       | Sample rate in Hz (default: `24000`).                                                   |
| `wsFactory`        | `SidekickVoiceWebSocketFactory`     | No       | Custom WebSocket factory (default: global `WebSocket`).                                 |
| `audioPlayback`    | `SidekickVoiceAudioPlayback`        | No       | Custom playback queue (default: `createBrowserAudioPlayback`).                          |
| `audioSource`      | `DeepgramFluxTtsAudioSource`        | No*      | Optional host synthesis override returning PCM16 `ArrayBuffer` chunks per sentence.     |
| `onSpeakingChange` | `(speaking: boolean) => void`       | No       | Fires when `isSpeaking` changes.                                                        |
| `onError`          | `(error: Error) => void`            | No       | Fires on token, WebSocket, server `Error`, or `audioSource` errors.                     |

### `DeepgramFluxTtsController`

| Member            | Type                                                                     | Description                                                                                         |
| :---------------- | :----------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `model`           | `Ref<string>`                                                            | Active Flux TTS voice model.                                                                        |
| `isSpeaking`      | `Ref<boolean>`                                                           | Whether sentence synthesis or streaming is currently active.                                        |
| `setModel(model)` | `(model: string) => void`                                                | Updates `model` and closes any open socket for a different voice.                                   |
| `pushDelta`       | `(delta: string, options?: DeepgramFluxTtsPushOptions) => Promise<void>` | Buffers text deltas, synthesises completed sentences immediately, or flushes if `final: true`.      |
| `flush()`         | `() => Promise<void>`                                                    | Synthesises any remaining buffered text.                                                            |
| `cancel()`        | `() => void`                                                             | Resets splitter, drops queued sentences, flushes playback, sends `Interrupt`, and aborts synthesis. |
| `close()`         | `() => Promise<void>`                                                    | Cancels active speech, sends `Close`, closes the socket, and closes owned playback.                 |

## Deepgram Flux Protocol Helpers

| Export                           | Signature / Value                                     | Description                                                                                                                                                               |
| :------------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `buildDeepgramFluxUrl(options)`  | `(options: BuildDeepgramFluxUrlOptions) => string`    | Builds the Flux STT WebSocket URL, strips forbidden token query params, and sets `eot_threshold=1.0` for `'ptt'` or `eot_threshold` + `eager_eot_threshold` for `'live'`. |
| `buildDeepgramTtsUrl(options?)`  | `(options?: BuildDeepgramTtsUrlOptions) => string`    | Builds the Flux TTS (`speak.v2`) WebSocket URL, validates `sampleRate`, `speed`, and `expressivity`, and strips forbidden token query params.                             |
| `buildDeepgramSubprotocols(jwt)` | `(jwt: string) => [string, string]`                   | Validates non-empty JWT and returns `['token', trimmedJwt]`.                                                                                                              |
| `createForceEndTurnMessage()`    | `() => string`                                        | Returns `'{"type":"ForceEndTurn"}'`.                                                                                                                                      |
| `createSpeakMessage(text)`       | `(text: string) => string`                            | Returns `'{"type":"Speak","text":...}'`.                                                                                                                                  |
| `createFlushMessage()`           | `() => string`                                        | Returns `'{"type":"Flush"}'`.                                                                                                                                             |
| `createInterruptMessage()`       | `() => string`                                        | Returns `'{"type":"Interrupt"}'`.                                                                                                                                         |
| `createCloseMessage()`           | `() => string`                                        | Returns `'{"type":"Close"}'`.                                                                                                                                             |
| `parseFluxMessage(raw)`          | `(raw: unknown) => DeepgramFluxServerMessage \| null` | Non-throwing parser returning `'Connected'`, `'TurnInfo'`, `'Error'`, `'Unknown'`, or `null`.                                                                             |
| `parseTtsServerMessage(raw)`     | `(raw: unknown) => DeepgramTtsServerMessage \| null`  | Non-throwing parser returning `'SpeechStarted'`, `'SpeechMetadata'`, `'Flushed'`, `'Cleared'`, `'Warning'`, `'Error'`, `'Unknown'`, or `null`.                            |
| `createSentenceSplitter()`       | `() => DeepgramFluxSentenceSplitter`                  | Buffers streamed text deltas and emits complete sentences on `.`, `!`, `?` + whitespace or newline boundaries.                                                            |

### Flux Constants

| Constant                            | Value                                |
| :---------------------------------- | :----------------------------------- |
| `DEFAULT_DEEPGRAM_FLUX_URL`         | `'wss://api.deepgram.com/v2/listen'` |
| `DEFAULT_DEEPGRAM_FLUX_MODEL`       | `'flux-general-en'`                  |
| `DEFAULT_DEEPGRAM_FLUX_ENCODING`    | `'linear16'`                         |
| `DEFAULT_DEEPGRAM_FLUX_SAMPLE_RATE` | `16000`                              |
| `DEFAULT_LIVE_EOT_THRESHOLD`        | `0.7`                                |
| `DEFAULT_LIVE_EAGER_EOT_THRESHOLD`  | `0.5`                                |
| `DEFAULT_DEEPGRAM_TTS_URL`          | `'wss://api.deepgram.com/v2/speak'`  |
| `DEFAULT_DEEPGRAM_TTS_MODEL`        | `'flux-ross-en'`                     |
| `DEFAULT_DEEPGRAM_TTS_ENCODING`     | `'linear16'`                         |
| `DEFAULT_DEEPGRAM_TTS_SAMPLE_RATE`  | `24000`                              |

## Browser Audio Helpers

| Export                                 | Signature                                                             | Description                                                                                                   |
| :------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| `isBrowserAudioSupported()`            | `() => boolean`                                                       | Checks for `navigator.mediaDevices.getUserMedia` and `AudioContext` / `webkitAudioContext`.                   |
| `float32ToPcm16(input)`                | `(input: Float32Array) => ArrayBuffer`                                | Clamps normalised `Float32Array` samples to `[-1, 1]` and converts to little-endian PCM16.                    |
| `createBrowserAudioCapture(options?)`  | `(options?: BrowserAudioCaptureOptions) => SidekickVoiceAudioCapture` | SSR-safe mic capture adapter emitting PCM16 `ArrayBuffer` frames.                                             |
| `createBrowserAudioPlayback(options?)` | `(options?: BrowserAudioPlaybackOptions) => BrowserAudioPlayback`     | SSR-safe Web Audio playback queue accepting `ArrayBuffer \| AudioBuffer` with instant `flush()` for barge-in. |

## Exported Types

`BuildDeepgramFluxUrlOptions`, `BuildDeepgramTtsUrlOptions`, `DeepgramFluxSentenceSplitter`, `DeepgramFluxServerMessage`, `DeepgramFluxTtsAudioSource`, `DeepgramFluxTtsAudioSourceContext`, `DeepgramFluxTtsController`, `DeepgramFluxTtsOptions`, `DeepgramFluxTtsPushOptions`, `DeepgramFluxTurnEventType`, `DeepgramTtsServerMessage`, `SidekickVoiceAudioCapture`, `SidekickVoiceAudioPlayback`, `SidekickVoiceController`, `SidekickVoiceMode`, `SidekickVoiceState`, `SidekickVoiceToken`, `SidekickVoiceTranscriptContext`, `SidekickVoiceWebSocket`, `SidekickVoiceWebSocketFactory`, `UseSidekickVoiceOptions`, `BrowserAudioCaptureOptions`, `BrowserAudioPlayback`, `BrowserAudioPlaybackOptions`.
