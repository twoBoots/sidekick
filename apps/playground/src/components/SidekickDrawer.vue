<script setup lang="ts">
import {
  SidekickSurface,
  useSidekick,
  useSidekickHotkey,
  type SidekickClient,
} from '@twoboots/sidekick-vue';
import { computed, ref } from 'vue';
import { playgroundCatalog } from '../catalog/index.js';
import type { WorkspaceStore } from '../store.js';

const props = defineProps<{
  client: SidekickClient;
  store: WorkspaceStore;
}>();

const sidekick = useSidekick();
const { activeToolNames } = sidekick;
const { lastInvalidatedKeys } = props.store;
const { status, lastCommand, turns, pendingActions, surfaces, lastError } = props.client;

const commandInput = ref('');
const conversationInput = ref('');
const commandInputRef = ref<HTMLInputElement | null>(null);
const confirmationInputs = ref<Record<string, string>>({});

const activeSurfaces = computed(() => Array.from(surfaces.value.values()));

useSidekickHotkey('Mod+K', () => {
  commandInputRef.value?.focus();
});

async function handleSendCommand(): Promise<void> {
  const input = commandInput.value.trim();
  if (input.length === 0) {
    return;
  }
  commandInput.value = '';
  await props.client.sendCommand(input);
}

async function handleSendMessage(): Promise<void> {
  const input = conversationInput.value.trim();
  if (input.length === 0) {
    return;
  }
  conversationInput.value = '';
  await props.client.sendMessage(input);
}

async function handleConfirmAction(actionId: string): Promise<void> {
  await props.client.executeAction(actionId, true);
}

async function handleConfirmExplicitAction(actionId: string): Promise<void> {
  const phrase = confirmationInputs.value[actionId] ?? '';
  await props.client.executeAction(actionId, {
    confirmed: true,
    confirmationInput: phrase,
  });
}

async function handleRejectAction(actionId: string): Promise<void> {
  await props.client.executeAction(actionId, false);
}

function updateConfirmationInput(actionId: string, value: string): void {
  confirmationInputs.value = {
    ...confirmationInputs.value,
    [actionId]: value,
  };
}
</script>

<template>
  <aside class="sidekick-drawer" data-testid="sidekick-drawer">
    <header class="drawer-header">
      <div>
        <h2>Sidekick Assistant</h2>
        <span class="client-status" :data-status="status">{{ status }}</span>
      </div>
      <button
        v-if="status === 'streaming'"
        type="button"
        class="cancel-btn"
        @click="props.client.cancel()"
      >
        Cancel
      </button>
    </header>

    <section class="drawer-section">
      <h3>Active Tools</h3>
      <div class="active-tools-list" data-testid="active-tools-list">
        <span v-for="toolName in activeToolNames" :key="toolName" class="tool-pill">
          {{ toolName }}
        </span>
      </div>
    </section>

    <section
      v-if="lastInvalidatedKeys.length > 0"
      class="invalidation-banner"
      data-testid="invalidation-banner"
    >
      <div>
        <strong>Cache Invalidated:</strong>
        <span>{{ lastInvalidatedKeys.join(', ') }}</span>
      </div>
      <button type="button" class="dismiss-btn" @click="props.store.clearInvalidated()">
        Dismiss
      </button>
    </section>

    <section class="drawer-section">
      <h3>Short Command <kbd>Mod+K</kbd></h3>
      <form class="prompt-form" data-testid="command-form" @submit.prevent="handleSendCommand">
        <input
          ref="commandInputRef"
          v-model="commandInput"
          type="text"
          class="prompt-input"
          placeholder="Try: filter done, inspect done, analytics, archive, reset"
          aria-label="Short command"
        />
        <button type="submit" class="submit-btn">Run</button>
      </form>
      <p v-if="lastCommand !== null && lastCommand.text.length > 0" class="command-reply">
        {{ lastCommand.text }}
      </p>
    </section>

    <section v-if="activeSurfaces.length > 0" class="drawer-section" data-testid="a2ui-surfaces">
      <h3>Dynamic Surface (A2UI v1.0)</h3>
      <SidekickSurface
        v-for="surface in activeSurfaces"
        :key="surface.surfaceId"
        :surface="surface"
        :catalog="playgroundCatalog"
      >
        <template #fallback="{ node }">
          <div class="surface-fallback" data-testid="surface-fallback">
            Unsupported component: {{ node.component }} ({{ node.id }})
          </div>
        </template>
      </SidekickSurface>
    </section>

    <section v-if="pendingActions.length > 0" class="drawer-section" data-testid="approval-cards">
      <h3>Action Approvals</h3>
      <div
        v-for="action in pendingActions"
        :key="action.actionId"
        class="approval-card"
        :data-tier="action.tier"
        :data-status="action.status"
        data-testid="approval-card"
      >
        <div class="approval-head">
          <strong>{{ action.title }}</strong>
          <span class="tier-tag">{{ action.tier }}</span>
        </div>
        <p class="approval-summary">{{ action.summary }}</p>

        <div v-if="action.status === 'pending' || action.status === 'failed'" class="approval-body">
          <div v-if="action.tier === 'explicit'" class="explicit-controls">
            <label class="phrase-label">
              Type <code>{{ action.confirmationPhrase }}</code> to confirm:
              <input
                :value="confirmationInputs[action.actionId] ?? ''"
                type="text"
                class="phrase-input"
                :placeholder="action.confirmationPhrase"
                aria-label="Confirmation phrase"
                @input="
                  updateConfirmationInput(
                    action.actionId,
                    ($event.target as HTMLInputElement).value,
                  )
                "
              />
            </label>
            <div class="approval-buttons">
              <button
                type="button"
                class="confirm-btn danger"
                @click="handleConfirmExplicitAction(action.actionId)"
              >
                Confirm Reset
              </button>
              <button type="button" class="reject-btn" @click="handleRejectAction(action.actionId)">
                Cancel
              </button>
            </div>
          </div>

          <div v-else class="approval-buttons">
            <button type="button" class="confirm-btn" @click="handleConfirmAction(action.actionId)">
              Confirm
            </button>
            <button type="button" class="reject-btn" @click="handleRejectAction(action.actionId)">
              Cancel
            </button>
          </div>
        </div>

        <p v-if="action.message !== undefined" class="approval-result">
          {{ action.status }}: {{ action.message }}
        </p>
      </div>
    </section>

    <section class="drawer-section">
      <div class="conversation-header">
        <h3>Conversation</h3>
        <button
          v-if="turns.length > 0"
          type="button"
          class="clear-btn"
          @click="props.client.clearConversation()"
        >
          Clear
        </button>
      </div>
      <div class="turn-list" data-testid="conversation-turns">
        <article v-for="turn in turns" :key="turn.turnId" class="turn-item">
          <div class="turn-user"><strong>You:</strong> {{ turn.input }}</div>
          <div class="turn-assistant"><strong>Sidekick:</strong> {{ turn.text || '...' }}</div>
        </article>
      </div>
      <form class="prompt-form" data-testid="conversation-form" @submit.prevent="handleSendMessage">
        <input
          v-model="conversationInput"
          type="text"
          class="prompt-input"
          placeholder="Ask Sidekick in conversation mode..."
          aria-label="Conversation message"
        />
        <button type="submit" class="submit-btn">Send</button>
      </form>
    </section>

    <p v-if="lastError !== null" class="drawer-error" data-testid="drawer-error">
      {{ lastError.message }}
    </p>
  </aside>
</template>

<style scoped>
.sidekick-drawer {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.75rem;
  background: #ffffff;
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.drawer-header h2 {
  margin: 0;
  font-size: 1.125rem;
  color: #0f172a;
}

.client-status {
  font-size: 0.75rem;
  color: #64748b;
  text-transform: uppercase;
}

.drawer-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.drawer-section h3 {
  margin: 0;
  font-size: 0.875rem;
  color: #334155;
}

.active-tools-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.tool-pill {
  padding: 0.1875rem 0.5rem;
  border-radius: 9999px;
  background: #f1f5f9;
  color: #0f172a;
  font-size: 0.75rem;
  font-family: monospace;
}

.invalidation-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-radius: 0.5rem;
  background: #ecfdf5;
  border: 1px solid #86efac;
  color: #166534;
  font-size: 0.8125rem;
}

.dismiss-btn,
.clear-btn,
.cancel-btn {
  padding: 0.25rem 0.5rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  background: #ffffff;
  font-size: 0.75rem;
  cursor: pointer;
}

.prompt-form {
  display: flex;
  gap: 0.5rem;
}

.prompt-input {
  flex: 1;
  padding: 0.5rem 0.625rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  font-size: 0.875rem;
}

.submit-btn {
  padding: 0.5rem 0.875rem;
  border: none;
  border-radius: 0.375rem;
  background: #2563eb;
  color: #ffffff;
  font-size: 0.875rem;
  cursor: pointer;
}

.command-reply {
  margin: 0;
  padding: 0.5rem 0.625rem;
  border-radius: 0.375rem;
  background: #f8fafc;
  font-size: 0.8125rem;
  color: #334155;
}

.surface-fallback {
  padding: 0.5rem;
  border: 1px dashed #f59e0b;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  color: #92400e;
}

.approval-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.5rem;
  background: #f8fafc;
}

.approval-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.tier-tag {
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  background: #fef3c7;
  color: #92400e;
  font-size: 0.75rem;
  font-weight: 600;
}

.approval-summary {
  margin: 0;
  font-size: 0.8125rem;
  color: #475569;
}

.explicit-controls {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.phrase-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.75rem;
  color: #334155;
}

.phrase-input {
  padding: 0.375rem 0.5rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
}

.approval-buttons {
  display: flex;
  gap: 0.5rem;
}

.confirm-btn {
  padding: 0.375rem 0.75rem;
  border: none;
  border-radius: 0.375rem;
  background: #16a34a;
  color: #ffffff;
  font-size: 0.8125rem;
  cursor: pointer;
}

.confirm-btn.danger {
  background: #dc2626;
}

.reject-btn {
  padding: 0.375rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  background: #ffffff;
  color: #334155;
  font-size: 0.8125rem;
  cursor: pointer;
}

.approval-result {
  margin: 0;
  font-size: 0.75rem;
  color: #334155;
}

.conversation-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.turn-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 14rem;
  overflow-y: auto;
}

.turn-item {
  padding: 0.5rem 0.625rem;
  border: 1px solid #e2e8f0;
  border-radius: 0.375rem;
  background: #f8fafc;
  font-size: 0.8125rem;
}

.turn-user {
  color: #0f172a;
}

.turn-assistant {
  margin-top: 0.25rem;
  color: #334155;
}

.drawer-error {
  margin: 0;
  font-size: 0.8125rem;
  color: #b91c1c;
}
</style>
