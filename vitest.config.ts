import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@twoboots/sidekick-core': fileURLToPath(
        new URL('./packages/core/src/index.ts', import.meta.url),
      ),
      '@twoboots/sidekick-vue': fileURLToPath(
        new URL('./packages/vue/src/index.ts', import.meta.url),
      ),
      '@twoboots/sidekick-voice': fileURLToPath(
        new URL('./packages/voice/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    include: [
      'packages/**/*.spec.{ts,tsx}',
      'apps/**/*.spec.{ts,tsx}',
      'docs/snippets/**/*.spec.{ts,tsx}',
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/*.spec.ts', '**/*.d.ts'],
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
