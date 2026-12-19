# Technical Design: Modular Voice Support (`sidekick-voice`)

Grounded in [rfc-sidekick-architecture/rfc.md](../rfc-sidekick-architecture/rfc.md) (`@twoboots/sidekick-voice` Deepgram Flux Integration, Resolved Architectural Decisions).

## Module Layout (`packages/voice/src/`)

| File | Responsibility |
| :--- | :--- |
| `types.ts` | Voice FSM states, modes (`ptt` \| `live`), ephemeral token shape, Deepgram Flux server message types, injectable `SidekickVoiceAudioCapture` / `SidekickVoiceAudioPlayback` / `WebSocket` factory interfaces, `UseSidekickVoiceOptions`, `SidekickVoiceController` |
| `flux.ts` | `buildDeepgramFluxUrl`, `buildDeepgramSubprotocols`, `createForceEndTurnMessage`, `parseFluxMessage` (strict URL construction with `eot_threshold=1.0` in `ptt` mode, `['token', jwt]` subprotocol, safe JSON parsing) |
| `audio.ts` | SSR-safe `createBrowserAudioCapture` (PCM16 mic capture + track cleanup) and `createBrowserAudioPlayback` (`AudioContext` streaming queue with instant `flush()` for barge-in) |
| `useSidekickVoice.ts` | `useSidekickVoice(options)` Vue 3.5+ composable implementing the Flux FSM, ephemeral JWT handshake, PTT, Hands-Free Live (`EagerEOT` + `TurnResumed` abort + native barge-in), and `onScopeDispose` teardown |
| `index.ts` | Public barrel exports and `SIDEKICK_VOICE_VERSION` |

Every source file has a colocated `.spec.ts` unit test file using Vitest + `happy-dom` with deterministic mock WebSocket and audio adapters.

## Key Design Invariants

### 1. Ephemeral JWT Security
- `getToken()` is invoked fresh on every `start()` transition (`idle` -> `connecting`).
- The JWT is passed exclusively as `new WebSocket(url, ['token', jwt])` — never appended to URL query parameters, never stored in `localStorage`/`sessionStorage`, and never logged.

### 2. Explicit Voice FSM
- Valid states: `'idle' | 'connecting' | 'listening' | 'processing' | 'speaking' | 'error'`.
- `start(mode)`: transitions `idle` -> `connecting` -> `listening` (or `error` on token/WS/mic failure, cleaning up any partially opened resources).
- `releasePTT()`: in `ptt` mode while `listening`, sends `ForceEndTurn` and transitions to `processing`.
- `stop()`: idempotently tears down WebSocket, capture tracks, playback queue, and in-flight `AbortController`s, returning to `idle`.
- `reset()`: clears `error` state back to `idle`.

### 3. `EagerEOT` Speculative Execution & Native Barge-In (`live` mode)
- On `EagerEndOfTurn`, starts speculative `onTranscript(transcript, { mode: 'conversation', eager: true, signal })` with a fresh `AbortController` and records `speculativeTurnIndex`.
- On `TurnResumed`, aborts the speculative `AbortController`, clears `speculativeTurnIndex`, and returns to `listening`.
- On `EndOfTurn`, if `speculativeTurnIndex === msg.turn_index` and transcript matches, awaits/reuses the in-flight speculative promise; otherwise aborts any stale speculative request and dispatches the final transcript cleanly.
- On `StartOfTurn` while `state === 'speaking'`, immediately calls `playback.flush()`, aborts active TTS/agent `AbortController`, fires `onBargeIn?.()`, and transitions to `listening`.
