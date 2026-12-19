import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const docsRoot = resolve(currentDir, '..');
const repoRoot = resolve(docsRoot, '..');

function normalizeBase(rawBase) {
  const withLeading = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

const normalizedBase = normalizeBase(process.env.CI_PAGES_BASE ?? '/');
const playgroundBase = `${normalizedBase}playground/`;

execFileSync('npm', ['--workspace=apps/playground', 'run', 'build'], {
  cwd: repoRoot,
  env: {
    ...process.env,
    PLAYGROUND_BASE: playgroundBase,
  },
  stdio: 'inherit',
});

const playgroundDist = resolve(repoRoot, 'apps/playground/dist');
const docsPlaygroundDist = resolve(docsRoot, '.vitepress/dist/playground');

rmSync(docsPlaygroundDist, { recursive: true, force: true });
cpSync(playgroundDist, docsPlaygroundDist, { recursive: true });
