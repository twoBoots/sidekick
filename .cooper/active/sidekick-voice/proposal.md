# Track Proposal: Modular Voice Support (`sidekick-voice`)

## Summary

Implement `@twoboots/sidekick-voice`, the optional browser voice composable package (`useSidekickVoice`) for Deepgram Flux STT + TTS over direct browser-to-Deepgram WebSockets authenticated with backend-minted short-lived ephemeral JWTs (`['token', jwt]` subprotocol). Supports both Push-to-Talk (PTT) and Hands-Free Live Conversation modes with `EagerEOT` speculative cancellation, persistent TTS conversation memory, and native barge-in.

## Scope

### In Scope
- Deepgram Flux protocol helpers (`buildDeepgramFluxUrl`, `buildDeepgramSubprotocols`, `createForceEndTurnMessage`, `parseFluxMessage`).
- SSR-safe Web Audio capture (`createBrowserAudioCapture`) and streaming playback queue with instant flush (`createBrowserAudioPlayback`), behind clean injectable interfaces for deterministic testing.
- `useSidekickVoice(options)` composable implementing:
  - Explicit finite state machine (`idle`, `connecting`, `listening`, `processing`, `speaking`, `error`).
  - Ephemeral JWT handshake (`getToken()` -> WebSocket `['token', jwt]` subprotocol, never in query string or persistent storage).
  - Push-to-Talk (`ptt`) mode (`eot_threshold=1.0` + `ForceEndTurn` on release -> Short Command dispatch).
  - Hands-Free Live (`live`) mode (automatic turn detection, `EagerEOT` speculative processing + `TurnResumed` abort, persistent TTS conversation memory, native barge-in flushing playback and aborting active streams on `StartOfTurn`).
  - Deterministic cleanup of `MediaStream` tracks, `AudioContext`, `AbortController`, and `WebSocket` on `stop()` or `onScopeDispose`.

### Out of Scope
- Server-side Deepgram token minting endpoint (host apps implement `POST /voice/token`).
- Interactive demo UI wiring (Track 5: `sidekick-playground`).
