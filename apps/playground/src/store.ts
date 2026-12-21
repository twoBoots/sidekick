import { computed, ref, type ComputedRef, type Ref } from 'vue';

/**
 * Supported top-level views in the playground workspace.
 */
export type WorkspaceView = 'board' | 'analytics';

/**
 * Supported lifecycle statuses for tasks on the board.
 */
export type TaskStatus = 'todo' | 'in_progress' | 'done';

/**
 * Filter value for the task board list.
 */
export type TaskFilter = 'all' | TaskStatus;

/**
 * Metric keys displayed on the analytics view.
 */
export type AnalyticsMetric = 'total' | TaskStatus;

/**
 * Task entry stored in the playground workspace store.
 */
export interface TaskItem {
  readonly id: string;
  readonly title: string;
  readonly status: TaskStatus;
}

/**
 * Task counts summarized by status.
 */
export interface TaskStatusCounts {
  readonly total: number;
  readonly todo: number;
  readonly in_progress: number;
  readonly done: number;
}

/**
 * Reactive store interface for the Task Board & Workspace Navigation playground.
 */
export interface WorkspaceStore {
  readonly activeView: Ref<WorkspaceView>;
  readonly tasks: Ref<readonly TaskItem[]>;
  readonly statusFilter: Ref<TaskFilter>;
  readonly searchQuery: Ref<string>;
  readonly highlightedMetric: Ref<AnalyticsMetric | null>;
  readonly lastInvalidatedKeys: Ref<readonly string[]>;
  readonly filteredTasks: ComputedRef<readonly TaskItem[]>;
  readonly taskCounts: ComputedRef<TaskStatusCounts>;
  setView(view: WorkspaceView): void;
  setFilter(filter: TaskFilter): void;
  setSearchQuery(query: string): void;
  setHighlightedMetric(metric: AnalyticsMetric | null): void;
  addTask(title: string, status?: TaskStatus): TaskItem;
  toggleTaskStatus(taskId: string): void;
  archiveCompleted(): number;
  resetWorkspace(): void;
  markInvalidated(keys: readonly string[]): void;
  clearInvalidated(): void;
}

const SEEDED_TASKS: readonly TaskItem[] = [
  { id: 'task-1', title: 'Draft quarterly roadmap', status: 'todo' },
  { id: 'task-2', title: 'Review API schema changes', status: 'in_progress' },
  { id: 'task-3', title: 'Publish release checklist', status: 'done' },
  { id: 'task-4', title: 'Update onboarding guide', status: 'done' },
];

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

/**
 * Creates a reactive workspace store seeded with 4 generic tasks.
 */
export function createWorkspaceStore(): WorkspaceStore {
  let taskSequence = SEEDED_TASKS.length;

  const activeView = ref<WorkspaceView>('board');
  const tasks = ref<readonly TaskItem[]>([...SEEDED_TASKS]);
  const statusFilter = ref<TaskFilter>('all');
  const searchQuery = ref('');
  const highlightedMetric = ref<AnalyticsMetric | null>(null);
  const lastInvalidatedKeys = ref<readonly string[]>([]);

  const filteredTasks = computed<readonly TaskItem[]>(() => {
    const query = searchQuery.value.trim().toLowerCase();
    return tasks.value.filter((task) => {
      if (statusFilter.value !== 'all' && task.status !== statusFilter.value) {
        return false;
      }
      if (query.length > 0 && !task.title.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  });

  const taskCounts = computed<TaskStatusCounts>(() => {
    let todo = 0;
    let inProgress = 0;
    let done = 0;

    for (const task of tasks.value) {
      if (task.status === 'todo') {
        todo += 1;
      } else if (task.status === 'in_progress') {
        inProgress += 1;
      } else {
        done += 1;
      }
    }

    return {
      total: tasks.value.length,
      todo,
      in_progress: inProgress,
      done,
    };
  });

  function setView(view: WorkspaceView): void {
    activeView.value = view;
  }

  function setFilter(filter: TaskFilter): void {
    statusFilter.value = filter;
  }

  function setSearchQuery(query: string): void {
    searchQuery.value = query;
  }

  function setHighlightedMetric(metric: AnalyticsMetric | null): void {
    highlightedMetric.value = metric;
  }

  function addTask(title: string, status: TaskStatus = 'todo'): TaskItem {
    taskSequence += 1;
    const item: TaskItem = {
      id: `task-${taskSequence}`,
      title: title.trim(),
      status,
    };
    tasks.value = [...tasks.value, item];
    return item;
  }

  function toggleTaskStatus(taskId: string): void {
    tasks.value = tasks.value.map((task) =>
      task.id === taskId ? { ...task, status: NEXT_STATUS[task.status] } : task,
    );
  }

  function archiveCompleted(): number {
    const remaining = tasks.value.filter((task) => task.status !== 'done');
    const archivedCount = tasks.value.length - remaining.length;
    tasks.value = remaining;
    return archivedCount;
  }

  function resetWorkspace(): void {
    taskSequence = SEEDED_TASKS.length;
    activeView.value = 'board';
    tasks.value = [...SEEDED_TASKS];
    statusFilter.value = 'all';
    searchQuery.value = '';
    highlightedMetric.value = null;
  }

  function markInvalidated(keys: readonly string[]): void {
    lastInvalidatedKeys.value = [...keys];
  }

  function clearInvalidated(): void {
    lastInvalidatedKeys.value = [];
  }

  return {
    activeView,
    tasks,
    statusFilter,
    searchQuery,
    highlightedMetric,
    lastInvalidatedKeys,
    filteredTasks,
    taskCounts,
    setView,
    setFilter,
    setSearchQuery,
    setHighlightedMetric,
    addTask,
    toggleTaskStatus,
    archiveCompleted,
    resetWorkspace,
    markInvalidated,
    clearInvalidated,
  };
}
