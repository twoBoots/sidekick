# Implementation Plan: GitHub Pages VitePress Documentation Site (`vitepress-docs`)

## Phase 1: Docs Workspace Scaffolding, VitePress Config & Playground Embedding
- [ ] Task: Root Workspace & Ignore Config + `docs/package.json` & `.vitepress/config.ts`
  - [ ] Sub-task: Register `"docs"` workspace and `docs:dev`/`docs:build`/`docs:preview` scripts in root `package.json`; add VitePress cache/dist ignores to `.gitignore`, `.oxlintrc.json`, and `.oxfmtrc.json`
  - [ ] Sub-task: Create `docs/package.json` (`vitepress`, `mermaid`, `vitepress-plugin-mermaid`) and `docs/.vitepress/config.ts` with `withMermaid`, local search, and `CI_PAGES_BASE` support
  - [ ] Sub-task: Update `apps/playground/vite.config.ts` to honor `PLAYGROUND_BASE` and add `docs/scripts/embed-playground.mjs` invoked by `docs:build`
- [ ] Task: Phase 1 Verification & Checkpoint

## Phase 2: Guides, API Reference, Executable Snippets & GitHub Actions Workflows
- [ ] Task: Documentation Content & CI-Verified Snippets (TDD)
  - [ ] Sub-task: Add `'docs/snippets/**/*.spec.{ts,tsx}'` to `vitest.config.ts` and write executable snippet tests (`docs/snippets/core-tools.spec.ts`, `vue-surface.spec.ts`, `voice-flux.spec.ts`) (Red -> Green)
  - [ ] Sub-task: Author `docs/index.md`, `docs/guide/*` (getting-started, architecture, tools-and-webmcp, a2ui, modes-and-approvals, voice), and `docs/api/*` (core, vue, voice) with Mermaid diagrams and zero forbidden domain terms
- [ ] Task: GitHub Pages Deploy & CI Integration
  - [ ] Sub-task: Create `.github/workflows/deploy-docs.yml` (`CI_PAGES_BASE: /sidekick/`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`)
  - [ ] Sub-task: Add `npm run docs:build` gate to `.github/workflows/ci.yml`
  - [ ] Sub-task: Run full verification (`npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `CI_PAGES_BASE=/sidekick/ npm run docs:build`, `npm run build`, `cooper validate`)
- [ ] Task: Phase 2 Verification & Checkpoint
