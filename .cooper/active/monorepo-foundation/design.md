# Technical Design: Monorepo Foundation & Tooling (`monorepo-foundation`)

## Architecture & Tooling Decisions

Grounded in [rfc-sidekick-architecture/rfc.md](../rfc-sidekick-architecture/rfc.md) (`Resolved Architectural Decisions`) and [.cooper/definition/tech-stack.md](../../definition/tech-stack.md):

1. **Workspace Layout**:
   - `packages/core` (`@twoboots/sidekick-core`) — Pure TypeScript + Zod 4 (`tsc` build, zero Vue/DOM dependencies).
   - `packages/vue` (`@twoboots/sidekick-vue`) — Vue 3.5+ composables + SFCs (Vite library mode + `vue-tsc` / `vite-plugin-dts`, `@vueuse/core` optional peer dependency).
   - `packages/voice` (`@twoboots/sidekick-voice`) — Pure TypeScript browser composable (`tsc` build, `vue` peer dependency).
   - `apps/playground` (`@twoboots/sidekick-playground`) — Private Vue 3 + Vite demo app.

2. **TypeScript Configuration**:
   - `tsconfig.base.json` at root defines strict compiler defaults (`target: ES2023`, `module: ESNext`, `moduleResolution: Bundler`, `strict: true`, `declaration: true`, `declarationMap: true`, `sourceMap: true`, `isolatedModules: true`).
   - Each workspace extends `../../tsconfig.base.json` and defines a `tsconfig.typecheck.json` excluding test exclusions so `npm run typecheck` checks both source and `.spec.ts` files.

3. **Testing & Coverage (`vitest.config.ts`)**:
   - Uses `@vitejs/plugin-vue`, `happy-dom`, and workspace source aliases (`@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, `@twoboots/sidekick-voice`) so cross-package tests run against live source without requiring prebuilds.
   - Enforces `@vitest/coverage-v8` thresholds of `80%` across lines, functions, branches, and statements for `packages/*/src/**/*.ts`.

4. **Linting & Formatting (OXC)**:
   - `.oxlintrc.json`: `typescript` and `unicorn` plugins, `correctness: error`, `no-unused-vars: error`, `no-explicit-any: error`.
   - `.oxfmtrc.json`: `semi: true`, `singleQuote: true`, `trailingComma: all`, `printWidth: 100`, `tabWidth: 2`.

5. **CI Workflow (`.github/workflows/ci.yml`)**:
   - Triggered on `push` to `main` and `pull_request`.
   - Runs on `ubuntu-latest` with Node 22: `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `CI=true npm test`, `npm run build`.
