import {
  buildDeepgramFluxUrl,
  buildDeepgramSubprotocols,
  useSidekickVoice,
  type SidekickVoiceAudioCapture,
  type SidekickVoiceAudioPlayback,
  type SidekickVoiceWebSocket,
  type SidekickVoiceWebSocketFactory,
} from '@twoboots/sidekick-voice';
import { describe, expect, it, vi } from 'vitest';

interface MockVoiceSocket extends SidekickVoiceWebSocket {
  readyState: number;
  sent: Array<string | ArrayBuffer | ArrayBufferView>;
  emitOpen(): void;
  emitJson(payload: unknown): void;
}

describe('docs snippet: voice-flux', () => {
  it('builds Flux URLs and subprotocols and completes a push-to-talk turn', async () => {
    const pttUrl = new URL(buildDeepgramFluxUrl({ mode: 'ptt' }));
    expect(pttUrl.searchParams.get('eot_threshold')).toBe('1.0');
    expect(pttUrl.searchParams.get('eager_eot_threshold')).toBeNull();
    expect(buildDeepgramSubprotocols('ephemeral-jwt')).toEqual(['token', 'ephemeral-jwt']);

    let activeSocket: MockVoiceSocket | null = null;
    const wsFactory: SidekickVoiceWebSocketFactory = () => {
      const socket: MockVoiceSocket = {
        readyState: 0,
        sent: [],
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        send(data) {
          this.sent.push(data);
        },
        close() {
          this.readyState = 3;
        },
        emitOpen() {
          this.readyState = 1;
          this.onopen?.({});
        },
        emitJson(payload: unknown) {
          this.onmessage?.({ data: JSON.stringify(payload) });
        },
      };
      activeSocket = socket;
      return socket;
    };

    const audioCapture: SidekickVoiceAudioCapture = {
      async start() {},
      async stop() {},
    };

    const audioPlayback: SidekickVoiceAudioPlayback = {
      async enqueue() {},
      flush() {},
      async close() {},
    };

    const transcripts: string[] = [];
    const voice = useSidekickVoice({
      getToken: async () => ({ jwt: 'ephemeral-jwt' }),
      onTranscript: (text) => {
        transcripts.push(text);
      },
      wsFactory,
      audioCapture,
      audioPlayback,
    });

    const startPromise = voice.start('ptt');
    await vi.waitFor(() => {
      expect(activeSocket).not.toBeNull();
    });
    activeSocket?.emitOpen();
    await startPromise;

    expect(voice.state.value).toBe('listening');

    voice.releasePTT();
    expect(voice.state.value).toBe('processing');
    expect(activeSocket?.sent).toContain(JSON.stringify({ type: 'ForceEndTurn' }));

    activeSocket?.emitJson({
      type: 'TurnInfo',
      event: 'EndOfTurn',
      transcript: 'Create a task for Friday review',
      turn_index: 0,
    });

    await vi.waitFor(() => {
      expect(voice.state.value).toBe('idle');
    });

    expect(transcripts).toEqual(['Create a task for Friday review']);
    expect(voice.finalTranscript.value).toBe('Create a task for Friday review');
  });
});
