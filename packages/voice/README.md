# `@twoboots/sidekick-voice`

Optional Deepgram Flux STT and TTS browser package (`useSidekickVoice` and `createDeepgramFluxTts`) for `@twoboots/sidekick`.

- **Flux STT (`/v2/listen`)**: Push-to-Talk (`ptt`) and Hands-Free Live (`live`) modes over direct browser WebSockets authenticated with `['token', jwt]`.
- **Flux TTS (`/v2/speak`)**: Direct browser connection to `wss://api.deepgram.com/v2/speak` using `['token', jwt]` subprotocol authentication, streaming `spoken` text deltas sentence-by-sentence with per-turn voice switching (`flux-ross-en`, `flux-sharon-en`), `speed` (`0.5` to `1.5`), `expressivity` (`-2` to `2`), and instant barge-in cancellation. Hosts that synthesise audio server-side can pass an optional `audioSource` override.

## Quick Example (Flux TTS)

```ts
import { createDeepgramFluxTts } from '@twoboots/sidekick-voice';

const tts = createDeepgramFluxTts({
  getToken: async () => {
    const res = await fetch('/api/voice/token', { method: 'POST' });
    return (await res.json()) as { jwt: string; expiresAt?: string };
  },
  model: 'flux-ross-en',
  speed: 1.05,
  expressivity: 1,
});

await tts.pushDelta('First sentence ready. ');
await tts.pushDelta('Second sentence complete.', { final: true });

// Switch voice persona for the next turn
tts.setModel('flux-sharon-en');
await tts.pushDelta('Speaking with Sharon now.', { final: true });
```

Peer dependencies: `@twoboots/sidekick-core` and `vue` (`^3.5.0`).

See the [repository README](https://github.com/twoBoots/sidekick) and documentation for usage.
