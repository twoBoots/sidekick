# Implementation Plan: Publish Packages as GitHub Release Tarballs (`release-tarballs`)

## Phase 1: Peer Dependencies, Externalisation, MIT Licence & Package READMEs
- [x] Task: Update Package Manifests, Vite Externalisation, Licence & Package READMEs (d261f32)
  - [x] Sub-task: Move `zod` to `peerDependencies` (and `devDependencies`) in `packages/core/package.json` and `packages/vue/package.json`; add `'zod'` to `external` in `packages/vue/vite.config.ts`
  - [x] Sub-task: Move `@twoboots/sidekick-core` to `peerDependencies` (and `devDependencies`) in `packages/vue/package.json` and `packages/voice/package.json`
  - [x] Sub-task: Add `"files": ["dist"]` to all three packages, add MIT `LICENSE` at root and in each package, and add concise `README.md` in each package
  - [x] Sub-task: Add "Install from a release" section to root `README.md` and `docs/guide/getting-started.md`
- [x] Task: Phase 1 Verification & Checkpoint

## Phase 2: Tarball Verification Script & GitHub Release Workflow
- [x] Task: Tarball Verification Script (`scripts/verify-tarballs.mjs`) & `.github/workflows/release.yml` (0684f19)
  - [x] Sub-task: Implement `scripts/verify-tarballs.mjs` checking version parity, tarball file whitelist (`dist/`, `package.json`, `README.md`, `LICENSE` only), and clean-room `--smoke-install` (`npm ls zod`, `npm ls @twoboots/sidekick-core`, ESM import check)
  - [x] Sub-task: Create `.github/workflows/release.yml` triggered on `v*` tags to verify, build, pack, smoke-test, and publish the GitHub Release with all three `.tgz` tarballs
  - [x] Sub-task: Run full verification (`lint`, `format:check`, `typecheck`, `CI=true npm test`, `npm run build`, `node scripts/verify-tarballs.mjs --smoke-install`, `cooper validate`)
- [x] Task: Phase 2 Verification & Checkpoint
