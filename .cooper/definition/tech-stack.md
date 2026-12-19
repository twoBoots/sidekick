# Technology Stack: `@twoboots/sidekick`

## Monorepo & Package Management

- **Runtime**: Node.js `>=22.0.0`
- **Package Manager**: npm `>=10.0.0` with npm workspaces (`packages/*`, `apps/*`)
- **Module Format**: ESM-only (`"type": "module"`)
- **Language**: TypeScript (`strict: true`, `target: ES2023`, `module: ESNext`, `moduleResolution: Bundler`, `isolatedModules: true`)

## Workspace Topology

| Path | Package Name | Role |
| :--- | :--- | :--- |
| `packages/core` | `@twoboots/sidekick-core` | Pure TypeScript + Zod 4 contracts, SSE event schemas, A2UI schemas, approval tiers, interaction mode types. Zero Vue or DOM dependency. |
| `packages/vue` | `@twoboots/sidekick-vue` | Vue 3.5+ headless composables, reactive tool registry, WebMCP mirror adapter, `SidekickSurface.vue`, cache-invalidation hook. |
| `packages/voice` | `@twoboots/sidekick-voice` | Optional browser WebSocket + Web Audio composable (`useSidekickVoice`) for Deepgram Flux STT + TTS. |
| `apps/playground` | `@twoboots/sidekick-playground` | Minimal Vue 3 + Vite interactive demo app with mock SSE agent, sample component catalog, and optional voice mode. |
| `docs` | `@twoboots/sidekick-docs` | VitePress + Mermaid documentation site with CI-verified snippets and embedded playground build for GitHub Pages. |

## Key Libraries

- **Schema & Validation**: Zod 4 (`zod@^4`) with native `z.toJSONSchema()` for JSON Schema generation.
- **UI Framework**: Vue `^3.5.0` (Composition API, `<script setup>`, `onScopeDispose`, `shallowRef`, `provide`/`inject`).
- **Browser & WebMCP Integration**: `@vueuse/core` as an optional peer dependency of `@twoboots/sidekick-vue` (`useWebMCP` progressive enhancement when installed and `document.modelContext` is available, graceful no-op otherwise).
- **Build Tooling**: Pure `tsc` for `@twoboots/sidekick-core` and `@twoboots/sidekick-voice`; Vite library mode + `vue-tsc` / `vite-plugin-dts` for `@twoboots/sidekick-vue`.

## Testing & Quality Gates

- **Test Runner**: Vitest (`vitest run --coverage`)
- **DOM & Component Testing**: `@testing-library/vue` + `happy-dom`
- **Coverage Provider**: `@vitest/coverage-v8`
- **Coverage Threshold**: `>80%` across lines, functions, branches, and statements for all packages in `packages/*`.
- **Linting**: Oxlint (`oxlint`) with `typescript` and `unicorn` plugins (`no-unused-vars: error`, `no-explicit-any: error`).
- **Formatting**: Oxfmt (`oxfmt --check .` / `oxfmt --write .`).
- **Spec Validation**: `cooper validate` in CI and before PR submission.
