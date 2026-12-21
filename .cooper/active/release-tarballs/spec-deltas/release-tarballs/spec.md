# Spec Delta: Release Tarball Packaging (`release-tarballs`)

## Requirements

### + Requirement: Single-Copy Peer Dependencies Across Workspace Packages
+ The system SHALL declare `zod` (`^4.6.7`) as a peer dependency in `@twoboots/sidekick-core` and `@twoboots/sidekick-vue`, declare `@twoboots/sidekick-core` as a peer dependency in `@twoboots/sidekick-vue` and `@twoboots/sidekick-voice`, and externalise `zod` and `@twoboots/sidekick-core` from `@twoboots/sidekick-vue`'s library bundle.

#### Scenario: Clean-room consumer installs all three tarballs with single copies of core and zod
+ GIVEN an empty Node project installs the packed `@twoboots/sidekick-core`, `@twoboots/sidekick-vue`, and `@twoboots/sidekick-voice` tarballs alongside `vue` and `zod`
+ WHEN running `npm ls zod` and `npm ls @twoboots/sidekick-core` and importing each package entry point
+ THEN exactly one copy of `zod` and one copy of `@twoboots/sidekick-core` are installed
+ AND all three package entry points import cleanly in ESM.

### + Requirement: Minimal Built-Only Package Tarballs & MIT Licence
+ The system SHALL include an MIT `LICENSE` at the repository root and in each publishable package, declare `"files": ["dist"]` in each package manifest, and ensure packed tarballs contain only `dist/`, `package.json`, `README.md`, and `LICENSE` with zero `src/` or `*.spec.*` files.

#### Scenario: Inspecting packed tarball contents
+ GIVEN `npm run build` has completed
+ WHEN `npm pack` runs for `packages/core`, `packages/vue`, and `packages/voice`
+ THEN every entry in each `.tgz` archive is under `package/dist/` or is `package/package.json`, `package/README.md`, or `package/LICENSE`.

### + Requirement: Automated GitHub Release Tarball Workflow
+ The system SHALL provide `.github/workflows/release.yml` triggered on `v*` tags that enforces package version parity with the tag, builds and verifies the three `.tgz` tarballs, and publishes a GitHub Release with `twoboots-sidekick-core-<version>.tgz`, `twoboots-sidekick-vue-<version>.tgz`, and `twoboots-sidekick-voice-<version>.tgz` attached.

#### Scenario: Pushing a version tag publishes verified release tarballs
+ GIVEN all three publishable packages match version `X.Y.Z`
+ WHEN tag `vX.Y.Z` is pushed
+ THEN `.github/workflows/release.yml` verifies version parity, builds, tests, packs, and attaches all three tarballs to the GitHub Release for `vX.Y.Z`.
