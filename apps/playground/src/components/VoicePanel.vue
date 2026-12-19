<script setup lang="ts">
import {
  useSidekickVoice,
  type SidekickVoiceAudioCapture,
  type SidekickVoiceAudioPlayback,
  type SidekickVoiceWebSocket,
} from '@twoboots/sidekick-voice';
import type { SidekickClient } from '@twoboots/sidekick-vue';
import { onUnmounted, ref } from 'vue';

const props = defineProps<{
  client: SidekickClient;
}>();

const samplePhrase = ref('filter done');
const bargeInCount = ref(0);
const playbackFlushedCount = ref(0);

interface SimulatedSocketHandle {
  emitTurnInfo(event: string, transcript: string, turnIndex: number): void;
}

let activeSocketHandle: SimulatedSocketHandle | null = null;
let liveTurnSequence = 0;

function createSimulatedCapture(): SidekickVoiceAudioCapture {
  let intervalId: ReturnType<typeof setInterval> | null = null;

  return {
    async start(onChunk) {
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
      intervalId = setInterval(() => {
        onChunk(new ArrayBuffer(320));
      }, 100);
    },
    stop() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    },
  };
}

function createSimulatedPlayback(): SidekickVoiceAudioPlayback {
  let cancelWait: (() => void) | null = null;

  return {
    enqueue() {
      return new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          cancelWait = null;
          resolve();
        }, 600);
        cancelWait = () => {
          clearTimeout(timer);
          cancelWait = null;
          resolve();
        };
      });
    },
    flush() {
      playbackFlushedCount.value += 1;
      cancelWait?.();
    },
    close() {
      cancelWait?.();
    },
  };
}

function createSimulatedSocket(): SidekickVoiceWebSocket {
  let readyState = 0;
  let closed = false;

  const socket: SidekickVoiceWebSocket = {
    get readyState() {
      return readyState;
    },
    send(data) {
      if (closed || typeof data !== 'string') {
        return;
      }
      try {
        const parsed = JSON.parse(data) as { type?: string };
        if (parsed.type === 'ForceEndTurn') {
          liveTurnSequence += 1;
          const idx = liveTurnSequence;
          queueMicrotask(() => {
            if (closed) {
              return;
            }
            socket.onmessage?.({
              data: JSON.stringify({
                type: 'TurnInfo',
                event: 'EndOfTurn',
                transcript: samplePhrase.value,
                turn_index: idx,
              }),
            });
          });
        }
      } catch {
        // Ignore non-JSON control messages.
      }
    },
    close() {
      closed = true;
      readyState = 3;
      if (activeSocketHandle !== null) {
        activeSocketHandle = null;
      }
    },
    onopen: null,
    onmessage: null,
    onerror: null,
    onclose: null,
  };

  activeSocketHandle = {
    emitTurnInfo(event: string, transcript: string, turnIndex: number) {
      if (closed) {
        return;
      }
      socket.onmessage?.({
        data: JSON.stringify({
          type: 'TurnInfo',
          event,
          transcript,
          turn_index: turnIndex,
        }),
      });
    },
  };

  queueMicrotask(() => {
    if (closed) {
      return;
    }
    readyState = 1;
    socket.onopen?.({});
    socket.onmessage?.({
      data: JSON.stringify({
        type: 'Connected',
        request_id: 'sim-flux-1',
        sequence_id: 1,
      }),
    });
  });

  return socket;
}

const voice = useSidekickVoice({
  getToken: async () => ({ jwt: 'simulated-ephemeral-token' }),
  wsFactory: () => createSimulatedSocket(),
  audioCapture: createSimulatedCapture(),
  audioPlayback: createSimulatedPlayback(),
  onTranscript: async (transcript, context) => {
    if (context.eager || transcript.trim().length === 0) {
      return;
    }
    if (context.mode === 'command') {
      await props.client.sendCommand(transcript);
    } else {
      await props.client.sendMessage(transcript);
    }
    if (!context.signal.aborted) {
      void voice.speak([new ArrayBuffer(64), new ArrayBuffer(64)]);
    }
  },
  onBargeIn: () => {
    bargeInCount.value += 1;
  },
});

const { state, mode, interimTranscript, finalTranscript, lastError } = voice;

async function startPushToTalk(): Promise<void> {
  await voice.start('ptt');
}

function releasePushToTalk(): void {
  voice.releasePTT();
}

async function toggleLiveMode(): Promise<void> {
  if (mode.value === 'live' && state.value !== 'idle' && state.value !== 'error') {
    await voice.stop();
    return;
  }
  await voice.start('live');
}

function simulateLiveUtterance(): void {
  if (mode.value !== 'live' || activeSocketHandle === null) {
    return;
  }
  liveTurnSequence += 1;
  const idx = liveTurnSequence;
  const phrase = samplePhrase.value;
  activeSocketHandle.emitTurnInfo('StartOfTurn', '', idx);
  activeSocketHandle.emitTurnInfo('Update', phrase, idx);
  activeSocketHandle.emitTurnInfo('EagerEndOfTurn', phrase, idx);
  activeSocketHandle.emitTurnInfo('EndOfTurn', phrase, idx);
}

function simulateBargeIn(): void {
  if (mode.value !== 'live' || activeSocketHandle === null) {
    return;
  }
  liveTurnSequence += 1;
  activeSocketHandle.emitTurnInfo('StartOfTurn', 'Wait, show all instead', liveTurnSequence);
}

onUnmounted(() => {
  void voice.stop();
});
</script>

<template>
  <section class="voice-panel" data-testid="voice-panel">
    <header class="voice-header">
      <h3>Simulated Voice Mode (Deepgram Flux)</h3>
      <span class="voice-state-pill" :data-state="state">{{ state }}</span>
    </header>

    <label class="phrase-picker">
      <span>Simulated utterance</span>
      <select v-model="samplePhrase" aria-label="Simulated voice phrase">
        <option value="filter done">filter done</option>
        <option value="show all">show all</option>
        <option value="analytics">analytics</option>
        <option value="board">board</option>
        <option value="archive">archive</option>
      </select>
    </label>

    <div class="voice-actions">
      <button
        type="button"
        class="voice-btn"
        :disabled="mode === 'ptt' && state === 'listening'"
        @click="startPushToTalk"
      >
        Start PTT
      </button>
      <button
        type="button"
        class="voice-btn"
        :disabled="!(mode === 'ptt' && state === 'listening')"
        @click="releasePushToTalk"
      >
        Release PTT
      </button>
      <button type="button" class="voice-btn" @click="toggleLiveMode">
        {{ mode === 'live' && state !== 'idle' ? 'Stop Live' : 'Start Live' }}
      </button>
      <button
        type="button"
        class="voice-btn"
        :disabled="mode !== 'live' || state === 'idle'"
        @click="simulateLiveUtterance"
      >
        Simulate Utterance
      </button>
      <button
        type="button"
        class="voice-btn warning"
        :disabled="mode !== 'live' || state !== 'speaking'"
        @click="simulateBargeIn"
      >
        Simulate Barge-In
      </button>
    </div>

    <dl class="voice-telemetry">
      <div>
        <dt>Mode</dt>
        <dd>{{ mode ?? 'none' }}</dd>
      </div>
      <div>
        <dt>Interim</dt>
        <dd>{{ interimTranscript || '—' }}</dd>
      </div>
      <div>
        <dt>Final</dt>
        <dd>{{ finalTranscript || '—' }}</dd>
      </div>
      <div>
        <dt>Barge-Ins / Flushes</dt>
        <dd>{{ bargeInCount }} / {{ playbackFlushedCount }}</dd>
      </div>
    </dl>

    <p v-if="lastError !== null" class="voice-error">{{ lastError.message }}</p>
  </section>
</template>

<style scoped>
.voice-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.5rem;
  background: #f8fafc;
}

.voice-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.voice-header h3 {
  margin: 0;
  font-size: 0.9375rem;
  color: #0f172a;
}

.voice-state-pill {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  background: #e2e8f0;
  color: #1e293b;
  font-size: 0.75rem;
  font-weight: 600;
}

.phrase-picker {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.8125rem;
  color: #475569;
}

.phrase-picker select {
  padding: 0.375rem 0.5rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  background: #ffffff;
}

.voice-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.voice-btn {
  padding: 0.375rem 0.625rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  background: #ffffff;
  color: #0f172a;
  font-size: 0.75rem;
  cursor: pointer;
}

.voice-btn.warning {
  border-color: #d97706;
  color: #92400e;
}

.voice-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.voice-telemetry {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  margin: 0;
  font-size: 0.75rem;
}

.voice-telemetry dt {
  color: #64748b;
}

.voice-telemetry dd {
  margin: 0.125rem 0 0;
  font-weight: 600;
  color: #0f172a;
}

.voice-error {
  margin: 0;
  font-size: 0.8125rem;
  color: #b91c1c;
}
</style>
