import { z } from 'zod';
import {
  SidekickApprovalTierSchema,
  SidekickToolScopeSchema,
  type SidekickApprovalTier,
  type SidekickToolScope,
} from './modes.js';

const FORBIDDEN_TOOL_NAMES = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Input configuration for a single Sidekick client tool entry.
 */
export interface SidekickToolConfig<TInput extends z.ZodType = z.ZodType> {
  readonly description: string;
  readonly scope: SidekickToolScope;
  readonly tier: SidekickApprovalTier;
  readonly input: TInput;
}

/**
 * Normalized Sidekick tool definition with its canonical `name` attached.
 */
export interface SidekickToolDefinition<
  TInput extends z.ZodType = z.ZodType,
  TName extends string = string,
> extends SidekickToolConfig<TInput> {
  readonly name: TName;
}

/**
 * Infers the parsed TypeScript input type from a Sidekick tool definition or config.
 */
export type SidekickToolInput<T extends SidekickToolConfig> = z.infer<T['input']>;

/**
 * JSON Schema representation emitted by `toJSONSchemas` for LLM tool calling.
 */
export interface SidekickToolJSONSchema {
  readonly name: string;
  readonly description: string;
  readonly scope: SidekickToolScope;
  readonly tier: SidekickApprovalTier;
  readonly parameters: Record<string, unknown>;
}

/**
 * Discriminated result returned by `validateArgs`.
 */
export type SidekickToolValidationResult<T = unknown> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: 'unknown_tool' | z.ZodError<T> };

/**
 * Record mapping canonical tool names to tool configurations.
 */
export type SidekickToolRecord = Record<string, SidekickToolConfig>;

/**
 * Readonly map of normalized tool definitions keyed by canonical tool name.
 */
export type SidekickToolDefinitionsMap<TDefs extends SidekickToolRecord> = {
  readonly [K in keyof TDefs]: SidekickToolDefinition<TDefs[K]['input'], K & string>;
};

/**
 * Shared client tool catalog supporting safe active-name intersection,
 * server-side JSON Schema export, and runtime argument validation.
 */
export interface SidekickToolCatalog<TDefs extends SidekickToolRecord = SidekickToolRecord> {
  readonly tools: SidekickToolDefinitionsMap<TDefs>;
  readonly definitions: SidekickToolDefinitionsMap<TDefs>;
  get<K extends keyof TDefs & string>(name: K): SidekickToolDefinitionsMap<TDefs>[K];
  get(name: string): SidekickToolDefinition | undefined;
  list(): readonly SidekickToolDefinition[];
  selectActive(activeNames: readonly string[]): readonly SidekickToolDefinition[];
  toJSONSchemas(activeNames?: readonly string[]): readonly SidekickToolJSONSchema[];
  validateArgs<K extends keyof TDefs & string>(
    name: K,
    rawArgs: unknown,
  ): SidekickToolValidationResult<z.infer<TDefs[K]['input']>>;
  validateArgs(name: string, rawArgs: unknown): SidekickToolValidationResult<unknown>;
}

/**
 * Defines a canonical, prototype-safe Sidekick client tool catalog backed by Zod 4 schemas.
 */
export function defineSidekickTools<const TDefs extends SidekickToolRecord>(
  definitionsInput: TDefs,
): SidekickToolCatalog<TDefs> {
  const normalized: Record<string, SidekickToolDefinition> = {};
  const orderedList: SidekickToolDefinition[] = [];

  for (const name of Object.keys(definitionsInput)) {
    if (name.length === 0) {
      throw new Error('Sidekick tool name must be a non-empty string.');
    }
    if (FORBIDDEN_TOOL_NAMES.has(name)) {
      throw new Error(`Sidekick tool name "${name}" is forbidden.`);
    }

    const entry = definitionsInput[name];
    const scope = SidekickToolScopeSchema.parse(entry.scope);
    const tier = SidekickApprovalTierSchema.parse(entry.tier);

    const definition: SidekickToolDefinition = Object.freeze({
      name,
      description: entry.description,
      scope,
      tier,
      input: entry.input,
    });

    normalized[name] = definition;
    orderedList.push(definition);
  }

  const frozenMap = Object.freeze(normalized) as SidekickToolDefinitionsMap<TDefs>;

  function get(name: string): SidekickToolDefinition | undefined {
    if (!Object.hasOwn(frozenMap, name)) {
      return undefined;
    }
    return frozenMap[name];
  }

  function list(): readonly SidekickToolDefinition[] {
    return [...orderedList];
  }

  function selectActive(activeNames: readonly string[]): readonly SidekickToolDefinition[] {
    const seen = new Set<string>();
    const selected: SidekickToolDefinition[] = [];

    for (const name of activeNames) {
      if (seen.has(name) || !Object.hasOwn(frozenMap, name)) {
        continue;
      }
      seen.add(name);
      selected.push(frozenMap[name]);
    }

    return selected;
  }

  function toJSONSchemas(activeNames?: readonly string[]): readonly SidekickToolJSONSchema[] {
    const toolsToSerialize = activeNames === undefined ? orderedList : selectActive(activeNames);

    return toolsToSerialize.map((tool) => ({
      name: tool.name,
      description: tool.description,
      scope: tool.scope,
      tier: tool.tier,
      parameters: z.toJSONSchema(tool.input) as Record<string, unknown>,
    }));
  }

  function validateArgs(name: string, rawArgs: unknown): SidekickToolValidationResult<unknown> {
    const tool = get(name);
    if (tool === undefined) {
      return { ok: false, error: 'unknown_tool' };
    }

    const parsed = tool.input.safeParse(rawArgs);
    if (!parsed.success) {
      return { ok: false, error: parsed.error };
    }

    return { ok: true, data: parsed.data };
  }

  return {
    tools: frozenMap,
    definitions: frozenMap,
    get: get as SidekickToolCatalog<TDefs>['get'],
    list,
    selectActive,
    toJSONSchemas,
    validateArgs: validateArgs as SidekickToolCatalog<TDefs>['validateArgs'],
  };
}
