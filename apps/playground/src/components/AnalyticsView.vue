<script setup lang="ts">
import { useSidekick, useSidekickContext, useSidekickTool } from '@twoboots/sidekick-vue';
import type { WorkspaceStore } from '../store.js';
import { workspaceTools } from '../tools.js';

const props = defineProps<{
  store: WorkspaceStore;
}>();

const sidekick = useSidekick();
const { taskCounts, highlightedMetric } = props.store;
const { activeToolNames } = sidekick;

useSidekickTool(
  workspaceTools.tools.highlightMetric,
  ({ metric }) => {
    props.store.setHighlightedMetric(metric);
    return { highlighted: metric, count: taskCounts.value[metric] };
  },
  { sidekick },
);

useSidekickContext('analytics', () => ({
  activeView: props.store.activeView.value,
  counts: taskCounts.value,
  highlightedMetric: highlightedMetric.value,
}));
</script>

<template>
  <section class="analytics-view" data-testid="analytics-view">
    <header class="analytics-header">
      <h2>Workspace Analytics</h2>
      <p class="analytics-subtitle">
        View-scoped tools (<code>filterTasks</code>, <code>createTask</code>) automatically
        unregistered when leaving Task Board.
      </p>
    </header>

    <div class="stats-grid">
      <div
        class="stat-box"
        :class="{ highlighted: highlightedMetric === 'total' }"
        :data-highlighted="highlightedMetric === 'total' ? 'true' : undefined"
        data-testid="metric-total"
      >
        <span class="stat-label">Total Tasks</span>
        <strong class="stat-value">{{ taskCounts.total }}</strong>
      </div>
      <div
        class="stat-box"
        :class="{ highlighted: highlightedMetric === 'todo' }"
        :data-highlighted="highlightedMetric === 'todo' ? 'true' : undefined"
        data-testid="metric-todo"
      >
        <span class="stat-label">To Do</span>
        <strong class="stat-value">{{ taskCounts.todo }}</strong>
      </div>
      <div
        class="stat-box"
        :class="{ highlighted: highlightedMetric === 'in_progress' }"
        :data-highlighted="highlightedMetric === 'in_progress' ? 'true' : undefined"
        data-testid="metric-in_progress"
      >
        <span class="stat-label">In Progress</span>
        <strong class="stat-value">{{ taskCounts.in_progress }}</strong>
      </div>
      <div
        class="stat-box"
        :class="{ highlighted: highlightedMetric === 'done' }"
        :data-highlighted="highlightedMetric === 'done' ? 'true' : undefined"
        data-testid="metric-done"
      >
        <span class="stat-label">Done</span>
        <strong class="stat-value">{{ taskCounts.done }}</strong>
      </div>
    </div>

    <div class="tools-panel">
      <h3>Currently Registered Tools</h3>
      <div class="tool-badges" data-testid="analytics-active-tools">
        <span v-for="toolName in activeToolNames" :key="toolName" class="tool-badge">
          {{ toolName }}
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.analytics-view {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.analytics-header h2 {
  margin: 0;
  font-size: 1.25rem;
  color: #0f172a;
}

.analytics-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  color: #64748b;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: 0.75rem;
}

.stat-box {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.875rem 1rem;
  border: 1px solid #e2e8f0;
  border-radius: 0.5rem;
  background: #ffffff;
}

.stat-box.highlighted {
  border-color: #2563eb;
  background: #eff6ff;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
}

.stat-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: #64748b;
}

.stat-value {
  font-size: 1.5rem;
  color: #0f172a;
}

.tools-panel {
  padding: 1rem;
  border: 1px solid #e2e8f0;
  border-radius: 0.5rem;
  background: #f8fafc;
}

.tools-panel h3 {
  margin: 0 0 0.625rem;
  font-size: 0.9375rem;
  color: #0f172a;
}

.tool-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.tool-badge {
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  background: #dbeafe;
  color: #1e40af;
  font-size: 0.75rem;
  font-weight: 600;
}
</style>
