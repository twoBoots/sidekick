# `@twoboots/sidekick-voice` API Reference

Optional Deepgram Flux STT/TTS composable, URL/subprotocol builders, message parser, and SSR-safe browser Web Audio capture & playback helpers.

## Version

| Export                   | Type           | Value / Description          |
| :----------------------- | :------------- | :--------------------------- |
| `SIDEKICK_VOICE_VERSION` | `const string` | Package version (`'0.1.0'`). |

## `useSidekickVoice(options)`

Vue 3.5+ composable managing a Deepgram Flux WebSocket session in Push-to-Talk (`'ptt'`) or Hands-Free Live (`'live'`) mode with automatic `onScopeDispose` teardown.

### `UseSidekickVoiceOptions`

| Option              | Type                                                                                     | Required | Description                                                                                  |
| :------------------ | :--------------------------------------------------------------------------------------- | :------- | :------------------------------------------------------------------------------------------- |
| `getToken`          | `() => Promise<SidekickVoiceToken>`                                                      | Yes      | Fetches a short-lived ephemeral JWT (`{ jwt, expiresAt? }`) from your backend.               |
| `onTranscript`      | `(transcript: string, context: SidekickVoiceTranscriptContext) => Promise<void> \| void` | No       | Invoked on `EagerEndOfTurn` (`eager: true` in `live` mode) and `EndOfTurn` (`eager: false`). |
| `onBargeIn`         | `() => void`                                                                             | No       | Fired when `StartOfTurn` interrupts active playback in `'live'` mode.                        |
| `onError`           | `(error: Error) => void`                                                                 | No       | Fired on token, WebSocket, audio, or `onTranscript` runtime errors.                          |
| `fluxUrl`           | `string`                                                                                 | No       | Custom Deepgram Flux WebSocket base URL (defaults to `DEFAULT_DEEPGRAM_FLUX_URL`).           |
| `model`             | `string`                                                                                 | No       | Flux model (defaults to `'flux-general-en'`).                                                |
| `encoding`          | `string`                                                                                 | No       | Audio encoding (defaults to `'linear16'`).                                                   |
| `sampleRate`        | `number`                                                                                 | No       | Sample rate in Hz (defaults to `16000`).                                                     |
| `eotThreshold`      | `number`                                                                                 | No       | End-of-turn confidence threshold in `'live'` mode (defaults to `0.7`).                       |
| `eagerEotThreshold` | `number`                                                                                 | No       | Eager end-of-turn threshold in `'live'` mode (defaults to `0.5`).                            |
| `eotTimeoutMs`      | `number`                                                                                 | No       | Optional Flux `eot_timeout_ms` query parameter.                                              |
| `wsFactory`         | `SidekickVoiceWebSocketFactory`                                                          | No       | Custom WebSocket factory (defaults to global `WebSocket`).                                   |
| `audioCapture`      | `SidekickVoiceAudioCapture`                                                              | No       | Custom microphone capture adapter (defaults to `createBrowserAudioCapture`).                 |
| `audioPlayback`     | `SidekickVoiceAudioPlayback`                                                             | No       | Custom audio playback queue (defaults to `createBrowserAudioPlayback`).                      |

### `SidekickVoiceController` Return Surface

| Member                | Type                                                                     | Description                                                                                             |
| :-------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| `state`               | `Ref<SidekickVoiceState>`                                                | `'idle' \| 'connecting' \| 'listening' \| 'processing' \| 'speaking' \| 'error'`                        |
| `mode`                | `Ref<SidekickVoiceMode \| null>`                                         | Active mode (`'ptt' \| 'live' \| null`).                                                                |
| `interimTranscript`   | `Ref<string>`                                                            | Live partial transcript updated on `StartOfTurn`, `Update`, `EagerEndOfTurn`, and `TurnResumed`.        |
| `finalTranscript`     | `Ref<string>`                                                            | Most recent finalized `EndOfTurn` transcript.                                                           |
| `conversationHistory` | `ShallowRef<readonly string[]>`                                          | Ordered finalized transcripts accumulated during `'live'` mode.                                         |
| `lastError`           | `ShallowRef<Error \| null>`                                              | Latest runtime error.                                                                                   |
| `isSupported`         | `ComputedRef<boolean>`                                                   | Whether WebSocket and audio capture (or injected adapters) are supported.                               |
| `start(mode)`         | `(mode: SidekickVoiceMode) => Promise<void>`                             | Fetches ephemeral JWT, connects via `['token', jwt]` subprotocol, and starts audio capture.             |
| `releasePTT()`        | `() => void`                                                             | Stops capture, sends `ForceEndTurn`, and transitions to `'processing'` when in `'ptt'` + `'listening'`. |
| `speak(chunks)`       | `(chunks: AsyncIterable<ArrayBuffer> \| ArrayBuffer[]) => Promise<void>` | Streams PCM16 audio chunks to `audioPlayback`, transitioning to `'speaking'`.                           |
| `stop()`              | `() => Promise<void>`                                                    | Aborts active turns/playback, tears down socket & mic, and resets state to `'idle'`.                    |
| `reset()`             | `() => void`                                                             | Stops active sessions and clears transcripts, `conversationHistory`, and `lastError`.                   |

## Deepgram Flux Protocol Helpers

| Export                           | Signature / Value                                     | Description                                                                                                                                                                        |
| :------------------------------- | :---------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `buildDeepgramFluxUrl(options)`  | `(options: BuildDeepgramFluxUrlOptions) => string`    | Builds the Flux WebSocket URL, stripping any forbidden token query params and configuring `eot_threshold=1.0` for `'ptt'` or `eot_threshold` + `eager_eot_threshold` for `'live'`. |
| `buildDeepgramSubprotocols(jwt)` | `(jwt: string) => [string, string]`                   | Validates non-empty JWT and returns `['token', trimmedJwt]`.                                                                                                                       |
| `createForceEndTurnMessage()`    | `() => string`                                        | Returns `'{"type":"ForceEndTurn"}'`.                                                                                                                                               |
| `parseFluxMessage(raw)`          | `(raw: unknown) => DeepgramFluxServerMessage \| null` | Non-throwing parser returning `'Connected'`, `'TurnInfo'`, `'Error'`, `'Unknown'`, or `null`.                                                                                      |

### Flux Constants

| Constant                            | Value                                |
| :---------------------------------- | :----------------------------------- |
| `DEFAULT_DEEPGRAM_FLUX_URL`         | `'wss://api.deepgram.com/v2/listen'` |
| `DEFAULT_DEEPGRAM_FLUX_MODEL`       | `'flux-general-en'`                  |
| `DEFAULT_DEEPGRAM_FLUX_ENCODING`    | `'linear16'`                         |
| `DEFAULT_DEEPGRAM_FLUX_SAMPLE_RATE` | `16000`                              |
| `DEFAULT_LIVE_EOT_THRESHOLD`        | `0.7`                                |
| `DEFAULT_LIVE_EAGER_EOT_THRESHOLD`  | `0.5`                                |

## Browser Audio Helpers

| Export                                 | Signature                                                             | Description                                                                                                   |
| :------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| `isBrowserAudioSupported()`            | `() => boolean`                                                       | Checks for `navigator.mediaDevices.getUserMedia` and `AudioContext` / `webkitAudioContext`.                   |
| `float32ToPcm16(input)`                | `(input: Float32Array) => ArrayBuffer`                                | Clamps normalized `Float32Array` samples to `[-1, 1]` and converts to little-endian PCM16.                    |
| `createBrowserAudioCapture(options?)`  | `(options?: BrowserAudioCaptureOptions) => SidekickVoiceAudioCapture` | SSR-safe microphone capture adapter emitting PCM16 `ArrayBuffer` frames.                                      |
| `createBrowserAudioPlayback(options?)` | `(options?: BrowserAudioPlaybackOptions) => BrowserAudioPlayback`     | SSR-safe Web Audio playback queue supporting `ArrayBuffer \| AudioBuffer` and instant `flush()` for barge-in. |

## Exported Types

`BuildDeepgramFluxUrlOptions`, `DeepgramFluxServerMessage`, `DeepgramFluxTurnEventType`, `SidekickVoiceAudioCapture`, `SidekickVoiceAudioPlayback`, `SidekickVoiceController`, `SidekickVoiceMode`, `SidekickVoiceState`, `SidekickVoiceToken`, `SidekickVoiceTranscriptContext`, `SidekickVoiceWebSocket`, `SidekickVoiceWebSocketFactory`, `UseSidekickVoiceOptions`, `BrowserAudioCaptureOptions`, `BrowserAudioPlayback`, `BrowserAudioPlaybackOptions`.
