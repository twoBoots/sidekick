# TypeScript Style Guide: `@twoboots/sidekick`

## General Conventions

- **Tooling & Formatting**: Use the OXC toolchain — **Oxlint** (`npm run lint`) for linting and **Oxfmt** (`npm run format` / `npm run format:check`) for formatting (2-space indent, single quotes, trailing commas, semicolons, 100-char print width).
- **Strict Typing**: Enforce `"strict": true` in `tsconfig.json`. Never use `any`; use `unknown` with Zod parsing or explicit type guards.
- **Declarations**: Prefer `const` over `let`. Never use `var`.
- **Exports**: Use explicit named exports across all library packages. Avoid default exports except where required by Vue SFCs (`*.vue`) or Vite config files.
- **Nullability & Equality**: Handle `null` and `undefined` explicitly. Always use strict equality (`===` / `!==`).

## Zod 4 & Protocol Contracts (`@twoboots/sidekick-core`)

- Define wire events (`spoken`, `a2ui`, `client_tool`, `invalidate`, `action_required`) as discriminated unions keyed on `type`.
- Derive TypeScript types via `z.infer<typeof Schema>` rather than duplicating interfaces manually.
- Use Zod 4's native `z.toJSONSchema()` for JSON Schema generation; keep schemas JSON-Schema-serializable (avoid unserializable transforms in public tool input schemas).

## Vue 3.5+ Composables & Components (`@twoboots/sidekick-vue`)

- Guard all browser-only globals (`window`, `document`, `navigator`, `WebSocket`, `AudioContext`) for SSR safety.
- Use `shallowRef` / `shallowReactive` for external stores and registries where deep proxy wrapping is unnecessary.
- Always pair resource or tool registration with `onScopeDispose` (or `onUnmounted` when DOM-bound) using identity-checked cleanup tokens so remount races never remove a newer registration.
- Keep `SidekickSurface.vue` strictly declarative: resolve components only from the host-supplied `catalog` map, never via arbitrary component names or `v-html`.

## Voice & Streaming (`@twoboots/sidekick-voice`)

- Model voice lifecycle as an explicit finite state machine (`idle`, `connecting`, `listening`, `processing`, `speaking`, `error`).
- Always tear down `MediaStream` tracks, `AudioContext`, and `WebSocket` connections deterministically on stop, error, or scope disposal.
- Never persist or log ephemeral JWTs; pass tokens exclusively via WebSocket subprotocol (`['token', jwt]`).

## Testing & Quality

- **Colocated Tests**: Place unit tests directly beside the source files they test using the `.spec.ts` naming convention (e.g., `useSidekickTool.ts` beside `useSidekickTool.spec.ts`).
- **Test Runner**: Vitest with `@testing-library/vue` and `happy-dom`.
- **TDD Workflow**: Red -> Green -> Refactor.
- **Coverage**: Maintain `>80%` coverage (lines, functions, branches, statements) across all packages.
