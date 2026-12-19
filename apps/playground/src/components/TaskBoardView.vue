<script setup lang="ts">
import { useSidekickContext, useSidekickTool } from '@twoboots/sidekick-vue';
import { ref } from 'vue';
import type { TaskFilter, TaskStatus, WorkspaceStore } from '../store.js';
import { workspaceTools } from '../tools.js';

const props = defineProps<{
  store: WorkspaceStore;
}>();

const { filteredTasks, statusFilter, searchQuery, taskCounts } = props.store;
const newTaskTitle = ref('');

const FILTER_OPTIONS: readonly { readonly value: TaskFilter; readonly label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
];

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

useSidekickTool(workspaceTools.tools.filterTasks, ({ status }) => {
  props.store.setFilter(status);
  return {
    status,
    visibleCount: filteredTasks.value.length,
  };
});

useSidekickTool(workspaceTools.tools.createTask, ({ title, status }) => {
  const created = props.store.addTask(title, status);
  return created;
});

useSidekickContext('board', () => ({
  activeView: props.store.activeView.value,
  statusFilter: statusFilter.value,
  searchQuery: searchQuery.value,
  counts: taskCounts.value,
}));

function handleAddTask(): void {
  const trimmed = newTaskTitle.value.trim();
  if (trimmed.length === 0) {
    return;
  }
  props.store.addTask(trimmed);
  newTaskTitle.value = '';
}
</script>

<template>
  <section class="board-view" data-testid="task-board-view">
    <header class="board-header">
      <div>
        <h2>Task Board</h2>
        <p class="board-subtitle">
          View-scoped tools active: <code>filterTasks</code>, <code>createTask</code>
        </p>
      </div>
      <div class="filter-chips" role="group" aria-label="Filter tasks by status">
        <button
          v-for="option in FILTER_OPTIONS"
          :key="option.value"
          type="button"
          class="filter-chip"
          :class="{ active: statusFilter === option.value }"
          @click="props.store.setFilter(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </header>

    <div class="board-controls">
      <input
        :value="searchQuery"
        type="search"
        class="search-input"
        placeholder="Search tasks..."
        aria-label="Search tasks"
        @input="props.store.setSearchQuery(($event.target as HTMLInputElement).value)"
      />
      <form class="add-task-form" @submit.prevent="handleAddTask">
        <input
          v-model="newTaskTitle"
          type="text"
          class="add-task-input"
          placeholder="New task title..."
          aria-label="New task title"
        />
        <button type="submit" class="add-task-btn">Add Task</button>
      </form>
    </div>

    <ul v-if="filteredTasks.length > 0" class="task-list" data-testid="task-list">
      <li v-for="task in filteredTasks" :key="task.id" class="task-item" data-testid="task-item">
        <span class="task-title">{{ task.title }}</span>
        <button
          type="button"
          class="status-badge"
          :class="`status-${task.status}`"
          :aria-label="`Cycle status for ${task.title}`"
          @click="props.store.toggleTaskStatus(task.id)"
        >
          {{ STATUS_LABELS[task.status] }}
        </button>
      </li>
    </ul>
    <p v-else class="empty-state" data-testid="empty-tasks">No tasks match the current filter.</p>
  </section>
</template>

<style scoped>
.board-view {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.board-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.board-header h2 {
  margin: 0;
  font-size: 1.25rem;
  color: #0f172a;
}

.board-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  color: #64748b;
}

.filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.filter-chip {
  padding: 0.375rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 9999px;
  background: #ffffff;
  color: #334155;
  font-size: 0.8125rem;
  cursor: pointer;
}

.filter-chip.active {
  border-color: #2563eb;
  background: #2563eb;
  color: #ffffff;
}

.board-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.search-input,
.add-task-input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.375rem;
  font-size: 0.875rem;
}

.search-input {
  flex: 1 1 12rem;
}

.add-task-form {
  display: flex;
  gap: 0.5rem;
  flex: 1 1 16rem;
}

.add-task-input {
  flex: 1;
}

.add-task-btn {
  padding: 0.5rem 0.875rem;
  border: none;
  border-radius: 0.375rem;
  background: #0f172a;
  color: #ffffff;
  font-size: 0.875rem;
  cursor: pointer;
}

.task-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.task-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border: 1px solid #e2e8f0;
  border-radius: 0.5rem;
  background: #ffffff;
}

.task-title {
  font-size: 0.9375rem;
  color: #0f172a;
}

.status-badge {
  padding: 0.25rem 0.625rem;
  border: none;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.status-todo {
  background: #e2e8f0;
  color: #334155;
}

.status-in_progress {
  background: #fef3c7;
  color: #92400e;
}

.status-done {
  background: #dcfce7;
  color: #166534;
}

.empty-state {
  padding: 1.5rem;
  border: 1px dashed #cbd5e1;
  border-radius: 0.5rem;
  text-align: center;
  color: #64748b;
}
</style>
