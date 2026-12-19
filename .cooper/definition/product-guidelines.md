# Product Guidelines: `@twoboots/sidekick`

## Architectural Principles

1. **Headless-First**: Export composables, typed state machines, and minimal render primitives (`SidekickSurface.vue`). Never bundle opinionated CSS, themes, or design-system widgets into library packages.
2. **Secure by Construction**:
   - Never render raw HTML (`v-html`), arbitrary dynamic component strings, or untrusted code from agent streams.
   - Never trust client-sent tool JSON schemas on the backend; host apps share canonical Zod 4 contracts from `@twoboots/sidekick-core` across frontend and backend, and clients advertise only active tool names + context metadata.
   - Never re-prompt the LLM to execute confirmed state-mutating actions; confirmation flows dispatch deterministically to the host `/action` endpoint.
3. **Progressive Enhancement**: Features like WebMCP (`document.modelContext`) and browser voice (`MediaRecorder` / `AudioWorklet` / WebSockets) must degrade gracefully when unsupported or SSR-rendered.
4. **Strict Framework Neutrality**: Keep all documentation, tests, specs, and playground examples domain-agnostic (e.g., task boards, workspace navigation, interactive canvases, and dashboards).

## Developer Experience & API Ergonomics

- **Composable Naming**: Prefix all Vue composables with `useSidekick*` (`useSidekickTool`, `useSidekickToolRegistry`, `useSidekickContext`, `useSidekickClient`, `useSidekickHotkey`, `useSidekickVoice`).
- **Zero-Boilerplate Type Inference**: `defineSidekickTools` and `useSidekickTool` infer handler parameter types directly from Zod 4 schemas without manual type annotations.
- **Explicit Lifecycle Safety**: Tool registration and teardown must be idempotent and identity-checked so rapid route transitions or component remounts never deregister a newer mount's handler.

## Documentation & Spec Standards

- Follow **Living Files Stand Alone**: `.cooper/specs/` and `.cooper/definition/` files describe current canonical behavior without ticket IDs, PR numbers, decision IDs, or bare section numbers.
- Use GIVEN / WHEN / THEN format for all capability specification requirements and spec deltas.
- Keep prose concise, technical, and example-driven.
