# Track Proposal: GitHub Pages VitePress Documentation Site (`vitepress-docs`)

## Summary

Add a VitePress documentation site (`docs/` workspace, `@twoboots/sidekick-docs`) deployed to GitHub Pages via GitHub Actions, featuring comprehensive guides, API references for `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice`, CI-verified executable code snippets (`docs/snippets/*.spec.ts`), Mermaid architecture diagrams, and the live built `apps/playground` embedded at `/sidekick/playground/`.

## Scope

### In Scope
- Add `"docs"` to root `package.json` workspaces alongside `docs:dev`, `docs:build`, and `docs:preview` scripts, and ignore `docs/.vitepress/dist/` and `docs/.vitepress/cache/` in `.gitignore` and `.oxlintrc.json` / `.oxfmtrc.json`.
- Author `docs/package.json` (`vitepress`, `mermaid`, `vitepress-plugin-mermaid`) and `docs/.vitepress/config.ts` honoring `process.env.CI_PAGES_BASE ?? '/'` (defaulting to `/sidekick/` in GitHub Pages deploy).
- Author documentation pages:
  - Landing page (`docs/index.md`) with hero actions (`Get Started`, `Live Playground`, `API Reference`) and pillar highlights.
  - Guides (`docs/guide/`): Getting Started, Architecture & Security Model (with Mermaid diagrams), Shared Tool Contracts (`defineSidekickTools` + `useSidekickTool` + WebMCP), A2UI v1.0 Declarative Rendering (`SidekickSurface.vue`), Dual Interaction Modes & 3-Tier Approvals, and Deepgram Flux Voice (`useSidekickVoice`).
  - API Reference (`docs/api/`): `core.md`, `vue.md`, `voice.md`.
- Author CI-verified executable snippets (`docs/snippets/*.spec.ts`) wired into `vitest.config.ts` (`docs/snippets/**/*.spec.{ts,tsx}`) so doc examples are tested against live workspace packages on every run.
- Build and embed `apps/playground` into `docs/.vitepress/dist/playground/` (with matching base path `${CI_PAGES_BASE}playground/`) as part of the docs build pipeline so visitors can launch the interactive playground directly on GitHub Pages.
- Add `.github/workflows/deploy-docs.yml` (matching `carve` Pages workflow with `CI_PAGES_BASE: /sidekick/`) and add `npm run docs:build` to `.github/workflows/ci.yml` on PRs.

### Out of Scope
- Custom domain DNS setup or external search index hosting (uses VitePress built-in local search).
- Changes to runtime behavior of `packages/core`, `packages/vue`, or `packages/voice`.
