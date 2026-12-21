import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(currentDir, '..');

const PACKAGES = [
  { dir: 'packages/core', tarballPrefix: 'twoboots-sidekick-core' },
  { dir: 'packages/vue', tarballPrefix: 'twoboots-sidekick-vue' },
  { dir: 'packages/voice', tarballPrefix: 'twoboots-sidekick-voice' },
];

const ALLOWED_ROOT_FILES = new Set([
  'package/package.json',
  'package/README.md',
  'package/LICENSE',
]);

function parseArgs(argv) {
  let expectedVersion = null;
  let outDir = null;
  let smokeInstall = false;

  for (const arg of argv) {
    if (arg.startsWith('--version=')) {
      expectedVersion = arg.slice('--version='.length);
    } else if (arg.startsWith('--out-dir=')) {
      outDir = resolve(process.cwd(), arg.slice('--out-dir='.length));
    } else if (arg === '--smoke-install') {
      smokeInstall = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { expectedVersion, outDir, smokeInstall };
}

function collectPackageVersions(tree, targetName, versions = new Set()) {
  if (!tree || typeof tree !== 'object') {
    return versions;
  }
  const deps = tree.dependencies;
  if (!deps || typeof deps !== 'object') {
    return versions;
  }
  for (const [name, node] of Object.entries(deps)) {
    if (
      name === targetName &&
      node &&
      typeof node === 'object' &&
      typeof node.version === 'string'
    ) {
      versions.add(node.version);
    }
    collectPackageVersions(node, targetName, versions);
  }
  return versions;
}

function collectInstalledPaths(tree, targetName) {
  const paths = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object' || !node.dependencies) {
      return;
    }
    for (const [name, child] of Object.entries(node.dependencies)) {
      if (
        name === targetName &&
        child &&
        typeof child === 'object' &&
        typeof child.path === 'string'
      ) {
        paths.add(child.path);
      }
      walk(child);
    }
  }
  walk(tree);
  return paths;
}

const { expectedVersion, outDir, smokeInstall } = parseArgs(process.argv.slice(2));

const manifests = PACKAGES.map((pkg) => {
  const manifestPath = resolve(repoRoot, pkg.dir, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  return { ...pkg, manifest };
});

const versions = new Set(manifests.map((entry) => entry.manifest.version));
if (versions.size !== 1) {
  throw new Error(
    `Package versions do not match: ${manifests.map((m) => `${m.manifest.name}@${m.manifest.version}`).join(', ')}`,
  );
}

const [resolvedVersion] = versions;
if (expectedVersion !== null && resolvedVersion !== expectedVersion) {
  throw new Error(
    `Package version (${resolvedVersion}) does not match expected tag version (${expectedVersion}).`,
  );
}

const packDir = outDir ?? mkdtempSync(resolve(tmpdir(), 'sidekick-tarballs-'));
mkdirSync(packDir, { recursive: true });

const createdTarballs = new Map();

try {
  for (const entry of manifests) {
    const pkgRoot = resolve(repoRoot, entry.dir);
    execFileSync('npm', ['pack', '--pack-destination', packDir], {
      cwd: pkgRoot,
      stdio: 'inherit',
    });

    const expectedFilename = `${entry.tarballPrefix}-${resolvedVersion}.tgz`;
    const tarballPath = resolve(packDir, expectedFilename);
    if (!existsSync(tarballPath)) {
      throw new Error(`Expected tarball not found: ${tarballPath}`);
    }

    const listing = execFileSync('tar', ['-tzf', tarballPath], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean);

    let hasDist = false;
    let hasReadme = false;
    let hasLicense = false;

    for (const filePath of listing) {
      if (filePath.includes('.spec.')) {
        throw new Error(`Tarball ${expectedFilename} contains test file: ${filePath}`);
      }
      if (filePath.startsWith('package/dist/')) {
        hasDist = true;
        continue;
      }
      if (ALLOWED_ROOT_FILES.has(filePath)) {
        if (filePath === 'package/README.md') hasReadme = true;
        if (filePath === 'package/LICENSE') hasLicense = true;
        continue;
      }
      throw new Error(`Tarball ${expectedFilename} contains disallowed file: ${filePath}`);
    }

    if (!hasDist || !hasReadme || !hasLicense) {
      throw new Error(
        `Tarball ${expectedFilename} missing required content (dist=${hasDist}, README=${hasReadme}, LICENSE=${hasLicense}).`,
      );
    }

    createdTarballs.set(entry.manifest.name, tarballPath);
    console.log(`✓ Verified ${expectedFilename} (${listing.length} files)`);
  }

  if (smokeInstall) {
    const consumerDir = mkdtempSync(resolve(tmpdir(), 'sidekick-consumer-'));
    try {
      const consumerPkg = {
        name: 'sidekick-tarball-consumer-smoke',
        private: true,
        type: 'module',
        dependencies: {
          '@twoboots/sidekick-core': `file:${createdTarballs.get('@twoboots/sidekick-core')}`,
          '@twoboots/sidekick-vue': `file:${createdTarballs.get('@twoboots/sidekick-vue')}`,
          '@twoboots/sidekick-voice': `file:${createdTarballs.get('@twoboots/sidekick-voice')}`,
          vue: '^3.5.0',
          zod: '^4.6.7',
        },
      };
      writeFileSync(
        resolve(consumerDir, 'package.json'),
        `${JSON.stringify(consumerPkg, null, 2)}\n`,
      );

      execFileSync('npm', ['install', '--no-audit', '--no-fund'], {
        cwd: consumerDir,
        stdio: 'inherit',
      });

      for (const depName of ['zod', '@twoboots/sidekick-core']) {
        const lsOutput = execFileSync('npm', ['ls', depName, '--all', '--long', '--json'], {
          cwd: consumerDir,
          encoding: 'utf8',
        });
        const tree = JSON.parse(lsOutput);
        const foundVersions = collectPackageVersions(tree, depName);
        const installedPaths = collectInstalledPaths(tree, depName);
        if (foundVersions.size !== 1 || installedPaths.size !== 1) {
          throw new Error(
            `Expected exactly 1 copy of ${depName}, found ${installedPaths.size} path(s) / versions: ${[...foundVersions].join(', ')}`,
          );
        }
        console.log(`✓ Verified single copy of ${depName}@${[...foundVersions][0]}`);
      }

      execFileSync(
        'node',
        [
          '--input-type=module',
          '-e',
          [
            "import * as core from '@twoboots/sidekick-core';",
            "import * as vuePkg from '@twoboots/sidekick-vue';",
            "import * as voicePkg from '@twoboots/sidekick-voice';",
            "import { z } from 'zod';",
            "const catalog = core.defineSidekickTools({ ping: { description: 'Ping', scope: 'app', tier: 'read', input: z.object({ ok: z.boolean() }) } });",
            'const schemas = catalog.toJSONSchemas();',
            "if (schemas.length !== 1 || typeof vuePkg.createSidekick !== 'function' || typeof voicePkg.useSidekickVoice !== 'function') throw new Error('Smoke import assertion failed');",
            "console.log('✓ Smoke imported core, vue, voice and verified single-Zod z.toJSONSchema()');",
          ].join(' '),
        ],
        { cwd: consumerDir, stdio: 'inherit' },
      );
    } finally {
      rmSync(consumerDir, { recursive: true, force: true });
    }
  }
} finally {
  if (outDir === null) {
    rmSync(packDir, { recursive: true, force: true });
  }
}
