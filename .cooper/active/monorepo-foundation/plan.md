# Implementation Plan: Monorepo Foundation & Tooling (`monorepo-foundation`)

## Phase 1: Root Tooling, Workspaces & Quality Gates
- [x] Task: Root TypeScript, Oxlint, Oxfmt & Vitest Configuration (78802c4)
  - [x] Sub-task: Configure root `package.json` devDependencies and scripts
  - [x] Sub-task: Author `tsconfig.base.json`, `.oxlintrc.json`, `.oxfmtrc.json`, and `vitest.config.ts`
- [~] Task: Workspace Package Manifests & Smoke Verification (TDD)
  - [~] Sub-task: Scaffold `packages/core`, `packages/vue`, `packages/voice`, and `apps/playground` manifests and `tsconfig.json` files
  - [ ] Sub-task: Write colocated workspace smoke tests (`*.spec.ts`) asserting package metadata and exports (Red)
  - [ ] Sub-task: Add minimal typed package entrypoints and Vite library config for `packages/vue` (Green)
  - [ ] Sub-task: Verify `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test` (>80% coverage), and `npm run build` (Refactor)
- [ ] Task: GitHub Actions CI Workflow
  - [ ] Sub-task: Author `.github/workflows/ci.yml` running lint, format check, typecheck, coverage tests, and build on Node 22
- [ ] Task: Phase 1 Verification & Checkpoint
