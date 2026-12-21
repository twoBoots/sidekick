# Spec Delta: Modular Voice Support (`@twoboots/sidekick-voice`)

## Requirements

### + Requirement: Deepgram Flux TTS (`speak.v2`) Sentence Streaming
+ The system SHALL provide a Deepgram Flux TTS adapter (`createDeepgramFluxTts` / `useSidekickVoice` TTS integration) connecting directly to `wss://api.deepgram.com/v2/speak` using `['token', jwt]` subprotocol authentication (or an optional host-supplied `audioSource`), streaming incoming `spoken` text deltas into `SidekickVoiceAudioPlayback` sentence-by-sentence without waiting for `turn_end`, and passing through `model`, `speed` (`0.5` to `1.5`), and `expressivity` (`-2` to `2`).

#### Scenario: Streaming spoken deltas produces audio on the first complete sentence
+ GIVEN a Flux TTS adapter configured with `getToken` and a playback queue
+ WHEN `spoken` text deltas arrive forming a complete sentence before `final: true`
+ THEN the adapter immediately transmits `{ type: 'Speak', text }` and `{ type: 'Flush' }` for that sentence
+ AND enqueues incoming binary audio chunks into `SidekickVoiceAudioPlayback` without waiting for the turn to end.

### + Requirement: Per-Turn Voice Switching
+ The system SHALL allow changing the Flux TTS `model` (such as `flux-ross-en` or `flux-sharon-en`) between turns so the next utterance synthesises with the newly selected voice.

#### Scenario: Switching voice model between turns
+ GIVEN a Flux TTS session previously synthesised an utterance with `flux-ross-en`
+ WHEN `setModel('flux-sharon-en')` is called before the next utterance
+ THEN the previous socket is closed and the next utterance connects to `/v2/speak` with `model=flux-sharon-en`.

### + Requirement: Instant TTS Barge-In & Synthesis Cancellation
+ The system SHALL immediately flush `SidekickVoiceAudioPlayback`, send `{ type: 'Interrupt' }` on an open `speak.v2` socket, discard queued sentences, and abort in-flight synthesis whenever push-to-talk starts, a new turn begins, `stop()`/`cancel()` is called, or Flux STT detects user speech (`StartOfTurn`).

#### Scenario: Barge-in stops playback and cancels pending sentences
+ GIVEN multi-sentence TTS playback is active in `useSidekickVoice`
+ WHEN Flux STT emits `StartOfTurn` or `stop()` is called
+ THEN `audioPlayback.flush()` executes immediately
+ AND `{ type: 'Interrupt' }` is transmitted and queued unsent sentences are discarded.
