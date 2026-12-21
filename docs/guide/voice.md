# Voice (Deepgram Flux)

`@twoboots/sidekick-voice` is an optional package providing `useSidekickVoice` for Push-to-Talk (`ptt`) and Hands-Free Live (`live`) voice over direct browser-to-Deepgram Flux WebSockets.

## Ephemeral JWT Handshake

Long-lived Deepgram API keys stay on your server. Tokens never go in WebSocket URL query strings.

1. Your backend mints a short-lived ephemeral JWT.
2. `useSidekickVoice` calls `options.getToken()` and builds the Flux URL via `buildDeepgramFluxUrl` (stripping any `token`, `jwt`, `access_token`, or `authorization` query params).
3. `useSidekickVoice` opens the WebSocket with `buildDeepgramSubprotocols(token.jwt)` (`['token', jwt]`).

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

## Voice State Machine

`useSidekickVoice` tracks the session as a 6-state FSM (`state: Ref<SidekickVoiceState>`):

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

- `buildDeepgramFluxUrl({ mode: 'ptt' })` sets `eot_threshold=1.0` and omits `eager_eot_threshold` so Flux waits for explicit key release.
- Bind `useSidekickHotkey` with `{ onPress, onRelease }`:
  - `onPress`: `voice.start('ptt')`
  - `onRelease`: `voice.releasePTT()` - stops mic capture, sends `{ type: 'ForceEndTurn' }`, and moves `state` to `'processing'`.
- On `EndOfTurn`, `onTranscript` runs with `{ mode: 'command', eager: false }`.

### Hands-Free Live (`live`)

- `buildDeepgramFluxUrl({ mode: 'live' })` defaults to `eot_threshold=0.7` and `eager_eot_threshold=0.5` (overridable via `eotThreshold` and `eagerEotThreshold`).
- **Speculative `EagerEndOfTurn`**: Triggers `onTranscript(transcript, { mode: 'conversation', eager: true, signal })` before final EOT.
- **`TurnResumed` abort**: If the user keeps speaking, `useSidekickVoice` aborts the speculative `AbortSignal`, flushes queued audio, and returns to `'listening'`.
- **Native barge-in**: On `StartOfTurn` while `state === 'speaking'`, `useSidekickVoice` calls `playback.flush()`, aborts active turn/speak controllers, transitions to `'listening'`, and fires `onBargeIn()`.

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

## Streaming TTS (`wss://api.deepgram.com/v2/speak`)

Browsers connect directly to `wss://api.deepgram.com/v2/speak` using `['token', jwt]` subprotocol authentication, reusing the same ephemeral JWT endpoint as Flux STT. Incoming `spoken` text deltas split on sentence boundaries and synthesise sentence-by-sentence without waiting for `turn_end`.

- **Voice controls**: Pass `model` (such as `'flux-ross-en'` or `'flux-sharon-en'`), `speed` (`0.5` to `1.5`), and integer `expressivity` (`-2` to `2`).
- **Per-turn voice switching**: Call `setModel('flux-sharon-en')` (or `voice.setTtsModel('flux-sharon-en')`) between turns so the next utterance opens `/v2/speak` with the updated voice.
- **Instant barge-in**: `cancel()` (and `StartOfTurn`, `TurnResumed`, `start('ptt')`, `stop()`, or `reset()` in `useSidekickVoice`) flushes `SidekickVoiceAudioPlayback`, sends `{ type: 'Interrupt' }`, discards queued sentences, and aborts active synthesis.
- **Server-side synthesis override**: If your host synthesises audio on the backend instead of connecting from the browser, pass `audioSource(sentence, { model, speed, expressivity, signal })` returning PCM16 `ArrayBuffer` chunks.

### Example: Standalone Flux TTS with Voice Switching

```ts
import { createDeepgramFluxTts } from '@twoboots/sidekick-voice';

const tts = createDeepgramFluxTts({
  getToken: async () => {
    const res = await fetch('/api/voice/token', { method: 'POST' });
    return (await res.json()) as { jwt: string; expiresAt?: string };
  },
  model: 'flux-ross-en',
  speed: 1.1,
  expressivity: 1,
});

await tts.pushDelta('Workspace status is green. ');
await tts.pushDelta('All tasks are up to date.', { final: true });

// Switch voice persona for the next turn
tts.setModel('flux-sharon-en');
await tts.pushDelta('Ready for your next command.', { final: true });
```

### Example: Integrated STT + TTS in `useSidekickVoice`

```ts
const voice = useSidekickVoice({
  getToken: async () => {
    const res = await fetch('/api/voice/token', { method: 'POST' });
    return (await res.json()) as { jwt: string; expiresAt?: string };
  },
  tts: {
    model: 'flux-ross-en',
    speed: 1.0,
    expressivity: 0,
  },
});

// Feed streamed spoken deltas as they arrive from the agent
await voice.pushSpokenDelta('First sentence. ');
await voice.pushSpokenDelta('Second sentence.', { final: true });

// Switch persona or cancel immediately on user action
voice.setTtsModel('flux-sharon-en');
voice.cancelTts();
```
