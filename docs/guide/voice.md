# Voice (Deepgram Flux)

`@twoboots/sidekick-voice` is an optional package providing `useSidekickVoice` for low-latency Push-to-Talk (`ptt`) and Hands-Free Live (`live`) conversations over direct browser-to-Deepgram Flux WebSockets.

## Ephemeral JWT Handshake

Browsers never receive your long-lived Deepgram API key, and tokens are **never** placed in WebSocket URL query parameters (which could leak into server logs or browser history). Instead:

1. Your host backend mints a short-lived ephemeral JWT.
2. `useSidekickVoice` calls `options.getToken()` and constructs the Flux URL via `buildDeepgramFluxUrl` (explicitly stripping any `token`, `jwt`, `access_token`, or `authorization` query params).
3. `useSidekickVoice` opens the WebSocket passing `buildDeepgramSubprotocols(token.jwt)` (`['token', jwt]`) as the WebSocket subprotocol tuple.

```mermaid
sequenceDiagram
  participant Browser as useSidekickVoice
  participant Backend as Host Token Endpoint
  participant Deepgram as Deepgram Flux (/v2/listen)

  Browser->>Backend: getToken()
  Backend-->>Browser: { jwt, expiresAt }
  Browser->>Deepgram: WebSocket(fluxUrl, ["token", jwt])
  Deepgram-->>Browser: Connected
  loop Audio Capture
    Browser->>Deepgram: PCM16 ArrayBuffer frames
    Deepgram-->>Browser: TurnInfo (StartOfTurn / Update / EagerEndOfTurn / TurnResumed / EndOfTurn)
  end
```

## Voice Finite State Machine

`useSidekickVoice` models the voice session as an explicit 6-state FSM (`state: Ref<SidekickVoiceState>`):

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> connecting: start(mode)
  connecting --> listening: socket open & mic ready
  connecting --> error: token/socket/mic failure
  listening --> processing: releasePTT() or EagerEndOfTurn / EndOfTurn
  processing --> listening: TurnResumed (live) or turn complete (live)
  processing --> speaking: speak(chunks)
  processing --> idle: PTT turn complete
  speaking --> listening: StartOfTurn barge-in (live) or playback done (live)
  speaking --> idle: playback done (ptt)
  listening --> idle: stop()
  processing --> idle: stop()
  speaking --> idle: stop()
  error --> idle: stop() / reset()
```

## Push-to-Talk (`ptt`) vs Hands-Free Live (`live`)

### Push-to-Talk (`ptt`)

- `buildDeepgramFluxUrl({ mode: 'ptt' })` sets `eot_threshold=1.0` and omits `eager_eot_threshold` so Deepgram waits until you explicitly release the key.
- Wire `useSidekickHotkey` with `{ onPress, onRelease }` hold-to-talk callbacks:
  - `onPress`: `voice.start('ptt')`
  - `onRelease`: `voice.releasePTT()` — stops microphone capture, sends `{ type: 'ForceEndTurn' }`, and transitions `state` to `'processing'`.
- When Deepgram emits `EndOfTurn`, `onTranscript` is invoked with `{ mode: 'command', eager: false }`.

### Hands-Free Live (`live`)

- `buildDeepgramFluxUrl({ mode: 'live' })` sets `eot_threshold=0.7` and `eager_eot_threshold=0.5` by default (configurable via `eotThreshold` and `eagerEotThreshold`).
- **Speculative `EagerEndOfTurn`**: Deepgram emits `EagerEndOfTurn` when the user appears finished speaking; `useSidekickVoice` triggers `onTranscript(transcript, { mode: 'conversation', eager: true, signal })` early.
- **Automatic `TurnResumed` Cancellation**: If the user keeps speaking, Deepgram emits `TurnResumed`. `useSidekickVoice` aborts the speculative `AbortSignal`, flushes any speculative audio playback, and returns to `'listening'`.
- **Native Barge-In**: If the user starts speaking (`StartOfTurn`) while `state === 'speaking'`, `useSidekickVoice` immediately calls `playback.flush()`, aborts active turn/speak controllers, transitions to `'listening'`, and fires `onBargeIn()`.

## Example: Push-to-Talk with `useSidekickHotkey`

```ts
import { useSidekickVoice } from '@twoboots/sidekick-voice';
import { useSidekickClient, useSidekickHotkey } from '@twoboots/sidekick-vue';

const client = useSidekickClient();

const voice = useSidekickVoice({
  getToken: async () => {
    const res = await fetch('/api/voice/token', { method: 'POST' });
    return (await res.json()) as { jwt: string; expiresAt?: string };
  },
  onTranscript: async (transcript, { mode, eager, signal }) => {
    if (signal.aborted) return;
    if (mode === 'command') {
      await client.sendCommand(transcript);
    } else if (!eager) {
      await client.sendMessage(transcript);
    }
  },
});

useSidekickHotkey('Alt+Space', {
  onPress: () => {
    void voice.start('ptt');
  },
  onRelease: () => {
    voice.releasePTT();
  },
});
```
