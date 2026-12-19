# Spec Delta: VitePress Documentation Site (`vitepress-docs`)

## Requirements

### + Requirement: VitePress Documentation Workspace & Mermaid Diagrams
+ The system SHALL provide a `docs` npm workspace (`@twoboots/sidekick-docs`) built with VitePress and Mermaid diagram support, honoring `CI_PAGES_BASE` for subpath deployments, with local search and guides + API references covering `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice`.

#### Scenario: Building the documentation site with a GitHub Pages base path
+ GIVEN dependencies are installed in the monorepo
+ WHEN `CI_PAGES_BASE=/sidekick/ npm run docs:build` is executed
+ THEN VitePress builds static HTML/JS/CSS into `docs/.vitepress/dist/` with zero broken internal links
+ AND asset URLs respect the `/sidekick/` base path.

### + Requirement: Embedded Interactive Playground in Docs Output
+ The system SHALL build `apps/playground` with base path `${CI_PAGES_BASE}playground/` and embed the production bundle into `docs/.vitepress/dist/playground/` during `npm run docs:build`.

#### Scenario: Verifying embedded playground bundle after docs build
+ GIVEN `CI_PAGES_BASE=/sidekick/ npm run docs:build` completes successfully
+ WHEN inspecting `docs/.vitepress/dist/playground/`
+ THEN `index.html` and compiled assets exist under `docs/.vitepress/dist/playground/` with `/sidekick/playground/` asset base paths.

### + Requirement: CI-Verified Executable Documentation Snippets
+ The system SHALL execute colocated documentation snippet tests (`docs/snippets/**/*.spec.{ts,tsx}`) via Vitest against the live `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` workspace packages.

#### Scenario: Running documentation snippet tests in CI
+ GIVEN executable snippet specs exist under `docs/snippets/`
+ WHEN `CI=true npm test` is executed
+ THEN all snippet specs compile and pass against the current package APIs.

### + Requirement: Automated GitHub Pages Deployment & PR Build Gate
+ The system SHALL provide `.github/workflows/deploy-docs.yml` to deploy `docs/.vitepress/dist` to GitHub Pages on pushes to `main` (and `workflow_dispatch`) with `CI_PAGES_BASE=/sidekick/`, and run `npm run docs:build` in `.github/workflows/ci.yml` on pull requests.

#### Scenario: Pull request verifies documentation build
+ GIVEN a pull request is opened against `main`
+ WHEN `.github/workflows/ci.yml` executes
+ THEN `npm run docs:build` succeeds before merge.
