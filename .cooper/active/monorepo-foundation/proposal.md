# Track Proposal: Monorepo Foundation & Tooling (`monorepo-foundation`)

## Summary

Establish the shared monorepo toolchain, workspace configuration, quality gates, and CI pipeline for `@twoboots/sidekick` so subsequent tracks (`sidekick-core`, `sidekick-vue`, `sidekick-voice`, `sidekick-playground`) can build, test, lint, format, and typecheck reliably from day one.

## Scope

### In Scope
- Root `package.json` devDependencies (`typescript`, `vitest`, `@vitest/coverage-v8`, `@testing-library/vue`, `@vitejs/plugin-vue`, `happy-dom`, `oxlint`, `oxfmt`, `vue`, `zod`).
- Shared `tsconfig.base.json` (`strict: true`, `ES2023`, `ESNext`, `Bundler`, `isolatedModules: true`).
- Shared `.oxlintrc.json` and `.oxfmtrc.json` matching `twoBoots` conventions (`no-unused-vars: error`, `no-explicit-any: error`, 2-space indent, single quotes, trailing commas, 100-char width).
- Root `vitest.config.ts` configured with `@vitejs/plugin-vue`, `happy-dom`, workspace source aliases, and `@vitest/coverage-v8` `>80%` thresholds across lines, functions, branches, and statements.
- Minimal workspace package manifests (`packages/core/package.json`, `packages/vue/package.json`, `packages/voice/package.json`, `apps/playground/package.json`) with build/typecheck scripts and placeholder entrypoints + smoke specs so workspace plumbing is verified end-to-end.
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) running `lint`, `format:check`, `typecheck`, `test`, `build`, and `cooper validate`.

### Out of Scope
- Implementing `@twoboots/sidekick-core` schemas or runtime logic (Track 2).
- Implementing `@twoboots/sidekick-vue` composables or `SidekickSurface.vue` (Track 3).
- Implementing `@twoboots/sidekick-voice` Deepgram Flux integration (Track 4).
- Implementing the interactive `apps/playground` application (Track 5).
