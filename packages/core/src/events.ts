import { z } from 'zod';
import { A2UIMessageSchema } from './a2ui.js';
import { SidekickModeSchema } from './modes.js';

/**
 * Approval tiers eligible for deterministic `action_required` approval pauses.
 */
export const SidekickActionRequiredTierSchema = z.enum(['confirm', 'explicit']);

/**
 * Approval tier requiring user confirmation (`confirm` or `explicit`).
 */
export type SidekickActionRequiredTier = z.infer<typeof SidekickActionRequiredTierSchema>;

/**
 * Terminal reason for a completed or interrupted turn.
 */
export const SidekickFinishReasonSchema = z.enum(['stop', 'action_pending', 'cancelled']);

/**
 * Turn finish reason type.
 */
export type SidekickFinishReason = z.infer<typeof SidekickFinishReasonSchema>;

/**
 * Signals the beginning of an agent turn.
 */
export const SidekickTurnStartEventSchema = z.object({
  type: z.literal('turn_start'),
  turnId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  mode: SidekickModeSchema,
});
export type SidekickTurnStartEvent = z.infer<typeof SidekickTurnStartEventSchema>;

/**
 * Streaming assistant spoken/text delta chunk.
 */
export const SidekickSpokenEventSchema = z.object({
  type: z.literal('spoken'),
  turnId: z.string().min(1),
  delta: z.string(),
  final: z.boolean(),
});
export type SidekickSpokenEvent = z.infer<typeof SidekickSpokenEventSchema>;

/**
 * Declarative A2UI v1.0 surface mutation event.
 */
export const SidekickA2UIEventSchema = z.object({
  type: z.literal('a2ui'),
  turnId: z.string().min(1),
  message: A2UIMessageSchema,
});
export type SidekickA2UIEvent = z.infer<typeof SidekickA2UIEventSchema>;

/**
 * Client-side UI tool invocation event.
 */
export const SidekickClientToolEventSchema = z.object({
  type: z.literal('client_tool'),
  turnId: z.string().min(1),
  callId: z.string().min(1),
  toolName: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
  expectResult: z.boolean().optional(),
});
export type SidekickClientToolEvent = z.infer<typeof SidekickClientToolEventSchema>;

/**
 * Host application cache invalidation event.
 */
export const SidekickInvalidateEventSchema = z.object({
  type: z.literal('invalidate'),
  turnId: z.string().min(1),
  keys: z.array(z.string().min(1)),
});
export type SidekickInvalidateEvent = z.infer<typeof SidekickInvalidateEventSchema>;

/**
 * Deterministic approval request event for `confirm` and `explicit` actions.
 */
export const SidekickActionRequiredEventSchema = z.object({
  type: z.literal('action_required'),
  turnId: z.string().min(1),
  actionId: z.string().min(1),
  tier: SidekickActionRequiredTierSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
  confirmationPhrase: z.string().min(1).optional(),
  expiresAt: z.string().min(1),
});
export type SidekickActionRequiredEvent = z.infer<typeof SidekickActionRequiredEventSchema>;

/**
 * Signals turn completion.
 */
export const SidekickTurnEndEventSchema = z.object({
  type: z.literal('turn_end'),
  turnId: z.string().min(1),
  finishReason: SidekickFinishReasonSchema,
});
export type SidekickTurnEndEvent = z.infer<typeof SidekickTurnEndEventSchema>;

/**
 * Structured protocol or execution error event.
 */
export const SidekickErrorEventSchema = z.object({
  type: z.literal('error'),
  turnId: z.string().min(1).optional(),
  code: z.string().min(1),
  message: z.string().min(1),
  retryable: z.boolean(),
});
export type SidekickErrorEvent = z.infer<typeof SidekickErrorEventSchema>;

/**
 * Unified discriminated union of all Sidekick SSE events keyed on `type`.
 */
export const SidekickEventSchema = z.discriminatedUnion('type', [
  SidekickTurnStartEventSchema,
  SidekickSpokenEventSchema,
  SidekickA2UIEventSchema,
  SidekickClientToolEventSchema,
  SidekickInvalidateEventSchema,
  SidekickActionRequiredEventSchema,
  SidekickTurnEndEventSchema,
  SidekickErrorEventSchema,
]);

/**
 * Union type of all validated Sidekick SSE events.
 */
export type SidekickEvent = z.infer<typeof SidekickEventSchema>;

/**
 * Request envelope sent to `POST /stream` for both `command` and `conversation` turns.
 */
export const SidekickStreamRequestSchema = z.object({
  mode: SidekickModeSchema,
  sessionId: z.string().min(1).optional(),
  turnId: z.string().min(1),
  input: z.string().min(1),
  activeTools: z.array(z.string()),
  context: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Stream request payload type.
 */
export type SidekickStreamRequest = z.infer<typeof SidekickStreamRequestSchema>;

/**
 * Request envelope sent to `POST /action` to deterministically confirm or reject a pending action.
 */
export const SidekickActionRequestSchema = z.object({
  actionId: z.string().min(1),
  confirmed: z.boolean(),
  confirmationInput: z.string().optional(),
  sessionId: z.string().min(1).optional(),
});

/**
 * Action execution request payload type.
 */
export type SidekickActionRequest = z.infer<typeof SidekickActionRequestSchema>;

/**
 * Execution outcome status returned by `POST /action`.
 */
export const SidekickActionStatusSchema = z.enum(['completed', 'rejected', 'failed']);

/**
 * Action execution outcome status type.
 */
export type SidekickActionStatus = z.infer<typeof SidekickActionStatusSchema>;

/**
 * Response envelope returned by `POST /action`.
 */
export const SidekickActionResponseSchema = z.object({
  actionId: z.string().min(1),
  status: SidekickActionStatusSchema,
  message: z.string().optional(),
  result: z.unknown().optional(),
  invalidate: z.array(z.string().min(1)).optional(),
});

/**
 * Action execution response payload type.
 */
export type SidekickActionResponse = z.infer<typeof SidekickActionResponseSchema>;

/**
 * Request envelope sent to `POST /tool-result` when a `client_tool` requests a round-trip result.
 */
export const SidekickToolResultRequestSchema = z.object({
  turnId: z.string().min(1),
  callId: z.string().min(1),
  sessionId: z.string().min(1).optional(),
  result: z.unknown().optional(),
  error: z.string().min(1).optional(),
  activeTools: z.array(z.string()).optional(),
});

/**
 * Client tool round-trip result payload type.
 */
export type SidekickToolResultRequest = z.infer<typeof SidekickToolResultRequestSchema>;
