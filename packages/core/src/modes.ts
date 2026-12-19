import { z } from 'zod';

/**
 * Supported Sidekick interaction modes.
 */
export const SidekickModeSchema = z.enum(['command', 'conversation']);

/**
 * Sidekick interaction mode (`command` or `conversation`).
 */
export type SidekickMode = z.infer<typeof SidekickModeSchema>;

/**
 * 3-tier safety classification for tools and server-enforced actions.
 */
export const SidekickApprovalTierSchema = z.enum(['read', 'confirm', 'explicit']);

/**
 * Approval tier (`read`, `confirm`, or `explicit`).
 */
export type SidekickApprovalTier = z.infer<typeof SidekickApprovalTierSchema>;

/**
 * Registration lifetime scope for a client tool.
 */
export const SidekickToolScopeSchema = z.enum(['app', 'view']);

/**
 * Tool registration scope (`app` or `view`).
 */
export type SidekickToolScope = z.infer<typeof SidekickToolScopeSchema>;
