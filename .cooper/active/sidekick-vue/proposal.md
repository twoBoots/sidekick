# Track Proposal: Vue 3.5+ Headless Runtime (`sidekick-vue`)

## Summary

Implement `@twoboots/sidekick-vue`, the headless-first Vue 3.5+ runtime package built on `@twoboots/sidekick-core`. It provides the reactive component-lifecycle-scoped tool registry, `useSidekickTool` with progressive WebMCP mirroring (`useWebMCP` via optional `@vueuse/core` peer dependency), `useSidekickContext`, `useSidekickClient` (unified Short Command & Long-Lived Conversation SSE streaming + deterministic `/action` & `/tool-result` execution + cache invalidation), `useSidekickHotkey`, and the strict catalog-only A2UI v1.0 renderer `SidekickSurface.vue`.

## Scope

### In Scope
- `createSidekick` / `provideSidekick` / `useSidekick` / `useSidekickToolRegistry`: reactive `shallowRef` tool & context registry with unique `Symbol` ownership tokens and Zod 4 runtime argument validation.
- `useSidekickTool(toolDef, handler, options?)`: auto-register on mount, identity-checked `onScopeDispose` cleanup, `app` and `view` scope support, and progressive WebMCP mirroring (`document.modelContext` via optional `@vueuse/core` peer dependency).
- `useSidekickContext(key, getter)`: lazy reactive context slice registration with identity-checked cleanup.
- `useSidekickClient(options)`: unified SSE client for `command` and `conversation` modes, advertising only `activeTools: string[]` + evaluated context, dispatching `client_tool` (with configurable `POST /tool-result` default + `onToolResult` hook), `a2ui` v1.0 surface mutations, `invalidate` (`onInvalidate`), and deterministic `executeAction` (`POST /action`).
- `useSidekickHotkey(combo, handler, options?)`: SSR-safe toggle and hold-to-talk keyboard shortcuts.
- `SidekickSurface.vue`: strict host-catalog A2UI v1.0 renderer (`Object.hasOwn` lookup, reactive `{ "@path" }` resolution, cycle detection, prop sanitization, `#fallback` slot, zero `v-html`).

### Out of Scope
- Deepgram Flux voice WebSocket & Web Audio integration (Track 4: `sidekick-voice`).
- Interactive Vue 3 + Vite demo application (Track 5: `sidekick-playground`).
- Opinionated visual CSS or design-system widgets.
