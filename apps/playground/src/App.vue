<script setup lang="ts">
import { SIDEKICK_CORE_VERSION } from '@twoboots/sidekick-core';
import { SIDEKICK_VOICE_VERSION } from '@twoboots/sidekick-voice';
import {
  SIDEKICK_VUE_VERSION,
  provideSidekick,
  useSidekickClient,
  useSidekickTool,
} from '@twoboots/sidekick-vue';
import { ref } from 'vue';
import AnalyticsView from './components/AnalyticsView.vue';
import SidekickDrawer from './components/SidekickDrawer.vue';
import TaskBoardView from './components/TaskBoardView.vue';
import VoicePanel from './components/VoicePanel.vue';
import { createMockSidekickFetch } from './mockAgent.js';
import { createWorkspaceStore } from './store.js';
import { workspaceTools } from './tools.js';

const sidekick = provideSidekick();

const store = createWorkspaceStore();
const { activeView } = store;
const showVoicePanel = ref(false);

useSidekickTool(
  workspaceTools.tools.navigateToView,
  ({ view }) => {
    store.setView(view);
    return { activeView: view };
  },
  { sidekick },
);

const mockFetch = createMockSidekickFetch(store);
const client = useSidekickClient({
  sidekick,
  fetch: mockFetch,
  onInvalidate: (keys) => {
    store.markInvalidated(keys);
  },
});
</script>

<template>
  <div class="playground-shell">
    <header class="workspace-header">
      <div>
        <h1>Sidekick Task Workspace</h1>
        <p class="version-line">
          core {{ SIDEKICK_CORE_VERSION }} · vue {{ SIDEKICK_VUE_VERSION }} · voice
          {{ SIDEKICK_VOICE_VERSION }}
        </p>
      </div>

      <nav class="workspace-nav" aria-label="Workspace views">
        <button
          type="button"
          class="nav-btn"
          :class="{ active: activeView === 'board' }"
          @click="store.setView('board')"
        >
          Task Board
        </button>
        <button
          type="button"
          class="nav-btn"
          :class="{ active: activeView === 'analytics' }"
          @click="store.setView('analytics')"
        >
          Analytics
        </button>
        <button
          type="button"
          class="nav-btn"
          :class="{ active: showVoicePanel }"
          @click="showVoicePanel = !showVoicePanel"
        >
          {{ showVoicePanel ? 'Hide Voice' : 'Voice Mode' }}
        </button>
      </nav>
    </header>

    <div class="workspace-grid">
      <main class="workspace-main">
        <TaskBoardView v-if="activeView === 'board'" :store="store" />
        <AnalyticsView v-else :store="store" />
      </main>

      <div class="workspace-side">
        <SidekickDrawer :client="client" :store="store" />
        <VoicePanel v-if="showVoicePanel" :client="client" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.playground-shell {
  max-width: 72rem;
  margin: 0 auto;
  padding: 1.5rem;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: #0f172a;
}

.workspace-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1rem;
  margin-bottom: 1.25rem;
  border-bottom: 1px solid #e2e8f0;
}

.workspace-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.version-line {
  margin: 0.25rem 0 0;
  font-size: 0.75rem;
  color: #64748b;
}

.workspace-nav {
  display: flex;
  gap: 0.5rem;
}

.nav-btn {
  padding: 0.5rem 0.875rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.5rem;
  background: #ffffff;
  color: #334155;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.nav-btn.active {
  border-color: #0f172a;
  background: #0f172a;
  color: #ffffff;
}

.workspace-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 1.25rem;
  align-items: start;
}

.workspace-side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

@media (max-width: 900px) {
  .workspace-grid {
    grid-template-columns: 1fr;
  }
}
</style>
