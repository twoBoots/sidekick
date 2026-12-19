# Technical Design: GitHub Pages VitePress Documentation Site (`vitepress-docs`)

Grounded in [.cooper/definition/tech-stack.md](../../definition/tech-stack.md) and the promoted living specs (`core-protocol`, `vue-runtime`, `voice-flux`, `playground-demo`).

## Workspace & Build Architecture

1. **Workspace Registration**:
   - Root `package.json` adds `"docs"` to `workspaces` and adds scripts:
     - `docs:dev`: `npm --workspace=docs run dev`
     - `docs:build`: `npm --workspace=docs run build`
     - `docs:preview`: `npm --workspace=docs run preview`
   - `.gitignore`, `.oxlintrc.json`, and `.oxfmtrc.json` ignore `docs/.vitepress/dist/` and `docs/.vitepress/cache/`.

2. **VitePress Configuration (`docs/.vitepress/config.ts`)**:
   - Wraps `defineConfig` with `withMermaid` from `vitepress-plugin-mermaid` so Mermaid architecture, sequence, and state diagrams render cleanly.
   - Reads `const base = process.env.CI_PAGES_BASE ?? '/';` so local dev runs at `/` while GitHub Pages deploys cleanly at `/sidekick/`.
   - Configures built-in local search (`search: { provider: 'local' }`), top navigation (`Guide`, `API`, `Playground`), and structured sidebar for `/guide/` and `/api/`.

3. **Embedded Interactive Playground (`/sidekick/playground/`)**:
   - `apps/playground/vite.config.ts` respects `process.env.PLAYGROUND_BASE ?? '/'`.
   - `docs/scripts/embed-playground.mjs` (invoked by `docs:build` after `vitepress build .`) builds `apps/playground` with `PLAYGROUND_BASE="${CI_PAGES_BASE ?? '/'}playground/"` and copies `apps/playground/dist` into `docs/.vitepress/dist/playground/`.
   - Links to `playground/` in VitePress use `target="_self"` / `rel` or clean relative/base-aware links so VitePress dead-link checking passes cleanly (`ignoreDeadLinks: [/playground/]`).

4. **CI-Verified Executable Snippets (`docs/snippets/*.spec.ts`)**:
   - `vitest.config.ts` adds `'docs/snippets/**/*.spec.{ts,tsx}'` to `test.include` (keeping `coverage.include` scoped to `packages/*/src/**/*.ts`).
   - Snippets exercise real imports from `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice`:
     - `docs/snippets/core-tools.spec.ts` (`defineSidekickTools`, `selectActive`, `toJSONSchemas`, `applyDataModelUpdate`)
     - `docs/snippets/vue-surface.spec.ts` (`provideSidekick`, `useSidekickTool`, `SidekickSurface.vue` with A2UI v1.0 `{ "@path" }`)
     - `docs/snippets/voice-flux.spec.ts` (`buildDeepgramFluxUrl`, `buildDeepgramSubprotocols`, `useSidekickVoice` PTT)

5. **GitHub Actions Workflows**:
   - `.github/workflows/deploy-docs.yml`: triggers on `push` to `main` and `workflow_dispatch`; builds with `CI_PAGES_BASE: /sidekick/`; uploads `docs/.vitepress/dist` via `actions/upload-pages-artifact@v3` and deploys via `actions/deploy-pages@v4`.
   - `.github/workflows/ci.yml`: adds `npm run docs:build` step so every PR verifies zero broken links, valid Mermaid/Markdown compilation, and clean playground embedding.

## Reuse check
- **Docs site generator (`vitepress`, `mermaid`, `vitepress-plugin-mermaid`)**:
  1. *Codebase*: No existing docs generator in `sidekick`.
  2. *Preferred libraries (`tech-stack.md`)*: Adding VitePress + Mermaid to `tech-stack.md` (matching `twoBoots/carve` and `twoBoots/cooper`).
  3. *Declared dependencies (`package.json`)*: Not yet declared; added cleanly to `docs/package.json` as devDependencies.
- **Playground embedding script (`docs/scripts/embed-playground.mjs`)**:
  1. *Codebase*: Reuses `apps/playground`'s existing `vite build` output (`apps/playground/dist`) via Node built-ins (`node:child_process`, `node:fs`) rather than duplicating playground source code.
  2. *Preferred libraries / declared dependencies*: Zero extra dependencies needed.
