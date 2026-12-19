import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';

const rawBase = process.env.CI_PAGES_BASE ?? '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default withMermaid(
  defineConfig({
    base,
    title: '@twoboots/sidekick',
    description:
      'Headless-first Vue 3.5+ AI sidekick framework with A2UI v1.0 rendering, Zod 4 client tools + WebMCP mirroring, and Deepgram Flux voice.',
    ignoreDeadLinks: [/playground/],
    themeConfig: {
      search: {
        provider: 'local',
      },
      nav: [
        { text: 'Guide', link: '/guide/getting-started' },
        { text: 'API', link: '/api/core' },
        {
          text: 'Playground',
          link: '/playground/',
          target: '_self',
        },
      ],
      sidebar: {
        '/guide/': [
          {
            text: 'Guide',
            items: [
              { text: 'Getting Started', link: '/guide/getting-started' },
              { text: 'Architecture & Security', link: '/guide/architecture' },
              { text: 'Tools & WebMCP', link: '/guide/tools-and-webmcp' },
              { text: 'A2UI v1.0 Surfaces', link: '/guide/a2ui' },
              { text: 'Modes & Approvals', link: '/guide/modes-and-approvals' },
              { text: 'Voice (Deepgram Flux)', link: '/guide/voice' },
            ],
          },
        ],
        '/api/': [
          {
            text: 'API Reference',
            items: [
              { text: '@twoboots/sidekick-core', link: '/api/core' },
              { text: '@twoboots/sidekick-vue', link: '/api/vue' },
              { text: '@twoboots/sidekick-voice', link: '/api/voice' },
            ],
          },
        ],
      },
      socialLinks: [{ icon: 'github', link: 'https://github.com/twoBoots/sidekick' }],
    },
  }),
);
