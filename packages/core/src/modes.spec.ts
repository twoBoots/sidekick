import { describe, expect, it } from 'vitest';
import {
  SidekickApprovalTierSchema,
  SidekickModeSchema,
  SidekickToolScopeSchema,
  type SidekickApprovalTier,
  type SidekickMode,
  type SidekickToolScope,
} from './modes.js';

describe('modes schemas', () => {
  it('validates supported interaction modes', () => {
    const command: SidekickMode = SidekickModeSchema.parse('command');
    const conversation: SidekickMode = SidekickModeSchema.parse('conversation');

    expect(command).toBe('command');
    expect(conversation).toBe('conversation');
    expect(SidekickModeSchema.safeParse('batch').success).toBe(false);
    expect(SidekickModeSchema.safeParse('').success).toBe(false);
  });

  it('validates 3-tier approval levels', () => {
    const read: SidekickApprovalTier = SidekickApprovalTierSchema.parse('read');
    const confirm: SidekickApprovalTier = SidekickApprovalTierSchema.parse('confirm');
    const explicit: SidekickApprovalTier = SidekickApprovalTierSchema.parse('explicit');

    expect([read, confirm, explicit]).toEqual(['read', 'confirm', 'explicit']);
    expect(SidekickApprovalTierSchema.safeParse('admin').success).toBe(false);
  });

  it('validates tool scope values', () => {
    const app: SidekickToolScope = SidekickToolScopeSchema.parse('app');
    const view: SidekickToolScope = SidekickToolScopeSchema.parse('view');

    expect([app, view]).toEqual(['app', 'view']);
    expect(SidekickToolScopeSchema.safeParse('global').success).toBe(false);
  });
});
