# Track Proposal: Publish Packages as GitHub Release Tarballs (`release-tarballs`)

## Summary

Enable external repositories to install `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` directly from GitHub Release tarball URLs with no npm registry and no auth token (supporting local installs, CI, and Docker builds).

## Scope

### In Scope
- Move `zod` (`^4.6.7`) to `peerDependencies` (and `devDependencies`) in `packages/core/package.json`, and externalise `zod` in `packages/vue/vite.config.ts` with `zod` as a peer dependency in `packages/vue/package.json`.
- Move `@twoboots/sidekick-core` to `peerDependencies` (and `devDependencies`) in `packages/vue/package.json` and `packages/voice/package.json`.
- Add `"files": ["dist"]`, MIT `LICENSE`, and concise `README.md` to `packages/core`, `packages/vue`, and `packages/voice`, plus MIT `LICENSE` at the repository root.
- Add `scripts/verify-tarballs.mjs` to validate version parity, tarball file whitelists (`dist/`, `package.json`, `README.md`, `LICENSE` only), and a clean-room install check (`npm ls zod` and `npm ls @twoboots/sidekick-core` single-copy + ESM import smoke test).
- Add `.github/workflows/release.yml` triggered on `v*` tags to verify version/tag parity, run quality gates, build & pack the three tarballs, verify them, and publish a GitHub Release with all three `.tgz` assets attached.
- Document "Install from a release" in root `README.md` and `docs/guide/getting-started.md`.

### Out of Scope
- Publishing to the public npmjs registry.
- Automated version-bump PRs (tags are created explicitly once package versions match).
