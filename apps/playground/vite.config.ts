import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.PLAYGROUND_BASE ?? '/',
  plugins: [vue()],
  resolve: {
    alias: {
      '@twoboots/sidekick-core': fileURLToPath(
        new URL('../../packages/core/src/index.ts', import.meta.url),
      ),
      '@twoboots/sidekick-vue': fileURLToPath(
        new URL('../../packages/vue/src/index.ts', import.meta.url),
      ),
      '@twoboots/sidekick-voice': fileURLToPath(
        new URL('../../packages/voice/src/index.ts', import.meta.url),
      ),
    },
  },
});
