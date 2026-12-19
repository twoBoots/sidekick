# Spec Delta: Monorepo Foundation (`monorepo-foundation`)

## Requirements

### + Requirement: Shared TypeScript & OXC Quality Gates
+ The system SHALL provide root TypeScript (`tsconfig.base.json`), Oxlint (`.oxlintrc.json`), and Oxfmt (`.oxfmtrc.json`) configurations enforcing strict typing, zero explicit `any`, and consistent formatting across all workspaces.

#### Scenario: Running lint, format, and typecheck across workspaces
+ GIVEN a developer runs `npm run lint`, `npm run format:check`, and `npm run typecheck` from the repository root
+ WHEN all workspace packages conform to the style guide
+ THEN every command exits with status code `0`.

### + Requirement: Workspace Vitest Runner & Coverage Thresholds
+ The system SHALL configure Vitest with `@vitejs/plugin-vue`, `happy-dom`, workspace source aliases, and `@vitest/coverage-v8` enforcing at least 80% coverage across lines, functions, branches, and statements for `packages/*/src/**/*.ts`.

#### Scenario: Running unit tests with coverage enforcement
+ GIVEN colocated `.spec.ts` files exist in `packages/*/src/`
+ WHEN `CI=true npm test` is executed
+ THEN Vitest resolves workspace aliases directly to package sources
+ AND enforces `>= 80%` coverage across lines, functions, branches, and statements.

### + Requirement: Workspace Package Skeletons & Build Scripts
+ The system SHALL declare npm workspace manifests for `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, `@twoboots/sidekick-voice`, and `@twoboots/sidekick-playground` with ESM exports, pure `tsc` builds for `core` and `voice`, Vite library mode build for `vue`, and optional `@vueuse/core` peer dependency on `vue`.

#### Scenario: Building all workspace packages cleanly
+ GIVEN dependencies are installed via `npm install`
+ WHEN `npm run build` is executed from the repository root
+ THEN `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` emit ESM bundles and `.d.ts` type declarations cleanly.

### + Requirement: Continuous Integration Workflow
+ The system SHALL include a GitHub Actions workflow (`.github/workflows/ci.yml`) that executes lint, format check, typecheck, tests with coverage, and workspace builds on pull requests and pushes to `main`.

#### Scenario: Pull request triggers CI verification
+ GIVEN a pull request is opened against `main`
+ WHEN GitHub Actions runs `.github/workflows/ci.yml`
+ THEN all quality gates (`lint`, `format:check`, `typecheck`, `test`, `build`) execute non-interactively on Node 22.
