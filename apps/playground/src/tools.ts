import { defineSidekickTools } from '@twoboots/sidekick-core';
import { z } from 'zod';

/**
 * Shared client tool catalog for the Task Board & Workspace Navigation playground.
 * Used by both the Vue UI (`useSidekickTool`) and the mock server (`selectActive` / `toJSONSchemas`).
 */
export const workspaceTools = defineSidekickTools({
  navigateToView: {
    description: 'Switch the active workspace view between the task board and analytics.',
    scope: 'app',
    tier: 'read',
    input: z.object({
      view: z.enum(['board', 'analytics']),
    }),
  },
  filterTasks: {
    description: 'Filter tasks displayed on the task board by status.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      status: z.enum(['all', 'todo', 'in_progress', 'done']),
    }),
  },
  createTask: {
    description: 'Add a new task to the task board.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      title: z.string().min(1),
      status: z.enum(['todo', 'in_progress', 'done']).optional(),
    }),
  },
  archiveCompletedTasks: {
    description: 'Archive all tasks currently marked as done.',
    scope: 'view',
    tier: 'confirm',
    input: z.object({}),
  },
  resetWorkspace: {
    description: 'Reset all workspace tasks and filters back to their default state.',
    scope: 'app',
    tier: 'explicit',
    input: z.object({}),
  },
  highlightMetric: {
    description: 'Highlight a specific task metric card on the analytics view.',
    scope: 'view',
    tier: 'read',
    input: z.object({
      metric: z.enum(['total', 'todo', 'in_progress', 'done']),
    }),
  },
});
