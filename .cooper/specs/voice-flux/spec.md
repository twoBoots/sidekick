# Capability Spec: Modular Voice Support (`@twoboots/sidekick-voice`)

## Requirements

### Requirement: Ephemeral JWT WebSocket Handshake
The system SHALL authenticate direct browser-to-Deepgram WebSockets using short-lived, backend-minted ephemeral JWTs passed exclusively via the `['token', jwt]` WebSocket subprotocol.

#### Scenario: Connecting to Deepgram Flux with an ephemeral JWT
GIVEN `useSidekickVoice` is configured with an async `getToken()` callback
WHEN a voice session transitions from `idle` to `connecting`
THEN the composable fetches a short-lived JWT from the host backend
AND opens a WebSocket with subprotocol `['token', jwt]` without placing tokens in URL query parameters or persistent storage.

### Requirement: Push-to-Talk (PTT) Mode
The system SHALL configure Deepgram Flux with `eot_threshold=1.0` in `ptt` mode and send `ForceEndTurn` on trigger release to finalize the user's command deterministically.

#### Scenario: Completing a push-to-talk command
GIVEN `useSidekickVoice` is started in `ptt` mode
WHEN the user holds and releases the push-to-talk trigger
THEN `ForceEndTurn` is transmitted over the Flux WebSocket on release
AND the finalized transcript is dispatched with `mode: 'command'` before returning to `idle`.

### Requirement: Hands-Free Live Conversation & Native Barge-In
The system SHALL support hands-free `live` mode with automatic turn detection, speculative `EagerEOT` cancellation on `TurnResumed`, persistent Flux TTS conversation memory, and immediate Web Audio playback flush on native barge-in (`StartOfTurn` while `speaking`).

#### Scenario: Speculative EagerEOT cancelled when user resumes speaking
GIVEN `useSidekickVoice` is active in `live` mode and receives `EagerEndOfTurn`
WHEN Deepgram Flux emits `TurnResumed` before `EndOfTurn`
THEN the speculative `AbortController` is aborted
AND the voice state returns to `listening`.

#### Scenario: User interrupts assistant speech in live mode
GIVEN `useSidekickVoice` is in the `speaking` state during a `live` conversation
WHEN Deepgram Flux detects user speech onset (`StartOfTurn`)
THEN the Web Audio playback queue is flushed immediately
AND the active TTS/agent stream is aborted
AND the state transitions back to `listening`.

### Requirement: Deterministic Resource Teardown
The system SHALL close all `MediaStream` tracks, `AudioContext` instances, `AbortController`s, and `WebSocket` connections cleanly when `stop()` is called or the enclosing Vue effect scope disposes.

#### Scenario: Unmounting a component with an active voice session
GIVEN an active voice session in `listening` or `speaking` state
WHEN the enclosing Vue scope disposes
THEN all microphone tracks, audio contexts, and WebSockets are closed
AND the voice state transitions to `idle`.

### Requirement: Deepgram Flux TTS (`speak.v2`) Sentence Streaming
The system SHALL provide a Deepgram Flux TTS adapter (`createDeepgramFluxTts` / `useSidekickVoice` TTS integration) connecting directly to `wss://api.deepgram.com/v2/speak` using `['token', jwt]` subprotocol authentication (or an optional host-supplied `audioSource`), streaming incoming `spoken` text deltas into `SidekickVoiceAudioPlayback` sentence-by-sentence without waiting for `turn_end`, and passing through `model`, `speed` (`0.5` to `1.5`), and `expressivity` (`-2` to `2`).

#### Scenario: Streaming spoken deltas produces audio on the first complete sentence
GIVEN a Flux TTS adapter configured with `getToken` and a playback queue
WHEN `spoken` text deltas arrive forming a complete sentence before `final: true`
THEN the adapter immediately transmits `{ type: 'Speak', text }` and `{ type: 'Flush' }` for that sentence
AND enqueues incoming binary audio chunks into `SidekickVoiceAudioPlayback` without waiting for the turn to end.

### Requirement: Per-Turn Voice Switching
The system SHALL allow changing the Flux TTS `model` (such as `flux-ross-en` or `flux-sharon-en`) between turns so the next utterance synthesises with the newly selected voice.

#### Scenario: Switching voice model between turns
GIVEN a Flux TTS session previously synthesised an utterance with `flux-ross-en`
WHEN `setModel('flux-sharon-en')` is called before the next utterance
THEN the previous socket is closed and the next utterance connects to `/v2/speak` with `model=flux-sharon-en`.

### Requirement: Instant TTS Barge-In & Synthesis Cancellation
The system SHALL immediately flush `SidekickVoiceAudioPlayback`, send `{ type: 'Interrupt' }` on an open `speak.v2` socket, discard queued sentences, and abort in-flight synthesis whenever push-to-talk starts, a new turn begins, `stop()`/`cancel()` is called, or Flux STT detects user speech (`StartOfTurn`).

#### Scenario: Barge-in stops playback and cancels pending sentences
GIVEN multi-sentence TTS playback is active in `useSidekickVoice`
WHEN Flux STT emits `StartOfTurn` or `stop()` is called
THEN `audioPlayback.flush()` executes immediately
AND `{ type: 'Interrupt' }` is transmitted and queued unsent sentences are discarded.
