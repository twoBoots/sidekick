# Technical Design: Publish Packages as GitHub Release Tarballs (`release-tarballs`)

## Package Manifest & Bundler Changes

1. **`packages/core/package.json`**:
   - Add `"files": ["dist"]`.
   - Move `"zod": "^4.6.7"` from `dependencies` to `peerDependencies` and `devDependencies`.
2. **`packages/vue/package.json` & `packages/vue/vite.config.ts`**:
   - Add `"files": ["dist"]`.
   - Move `"@twoboots/sidekick-core": "^0.1.0"` from `dependencies` to `peerDependencies` and `devDependencies`.
   - Add `"zod": "^4.6.7"` to `peerDependencies` and `devDependencies`, and add `'zod'` to `build.rolldownOptions.external` in `packages/vue/vite.config.ts` so `sidekick-vue` never bundles a duplicate copy of Zod.
3. **`packages/voice/package.json`**:
   - Add `"files": ["dist"]`.
   - Move `"@twoboots/sidekick-core": "^0.1.0"` from `dependencies` to `peerDependencies` and `devDependencies`.
4. **Licence & Package READMEs**:
   - MIT `LICENSE` (Copyright (c) 2026 twoBoots) at root and in `packages/{core,vue,voice}/LICENSE`.
   - Concise `README.md` in `packages/{core,vue,voice}/README.md`.

## Tarball Verification & Release Workflow

1. **`scripts/verify-tarballs.mjs`**:
   - Reads `packages/{core,vue,voice}/package.json`, validates version parity (and optional `--version=X.Y.Z` tag check).
   - Runs `npm pack --pack-destination <outDir>` for each package and asserts exact filenames:
     - `twoboots-sidekick-core-<version>.tgz`
     - `twoboots-sidekick-vue-<version>.tgz`
     - `twoboots-sidekick-voice-<version>.tgz`
   - Lists tarball entries with `tar -tzf` and fails if any entry is outside `package/dist/`, `package/package.json`, `package/README.md`, or `package/LICENSE`, or matches `*.spec.*`.
   - Optional `--smoke-install` mode: creates a temp project, installs all three `.tgz` files + `vue` + `zod`, verifies `npm ls zod --json` and `npm ls @twoboots/sidekick-core --json` each resolve to exactly one copy, and imports `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` in Node ESM.
2. **`.github/workflows/release.yml`**:
   - Triggered on `push: tags: ['v*']` with `permissions: contents: write`.
   - Verifies package versions match `${GITHUB_REF_NAME#v}`, runs `npm ci`, `lint`, `format:check`, `typecheck`, `CI=true npm test`, `npm run build`, packs & verifies tarballs (including `--smoke-install`), and creates the GitHub Release via `gh release create` attaching all three `.tgz` files.

## Reuse check
- **`scripts/verify-tarballs.mjs`**: Uses only Node built-ins (`node:child_process`, `node:fs`, `node:os`, `node:path`) and existing `npm` / `tar` binaries; no new dependencies required.
