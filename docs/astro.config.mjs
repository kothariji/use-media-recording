// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import starlightThemeFlexoki from 'starlight-theme-flexoki';

const repo = 'https://github.com/kothariji/use-media-recording';

export default defineConfig({
  site: 'https://kothariji.github.io',
  base: '/use-media-recording',
  // Internal links are relative, so they only resolve at URLs ending in a slash. GitHub Pages
  // redirects to add it; this makes dev do the same.
  trailingSlash: 'always',
  integrations: [
    react(),
    starlight({
      title: 'use-media-recording',
      description: 'A React hook for recording a MediaStream, built for long, must-not-lose sessions.',
      plugins: [starlightThemeFlexoki()],
      social: [
        { icon: 'github', label: 'GitHub', href: repo },
        { icon: 'npm', label: 'npm', href: 'https://www.npmjs.com/package/use-media-recording' },
      ],
      editLink: { baseUrl: `${repo}/edit/master/docs/` },
      lastUpdated: true,
      customCss: ['./src/styles/wide-page.css'],
      sidebar: [
        { label: 'Start here', items: [{ slug: 'installation' }, { slug: 'quick-start' }] },
        {
          label: 'Guides',
          items: [
            { slug: 'guides/recording' },
            { slug: 'guides/uploading-chunks' },
            { slug: 'guides/limits' },
            { slug: 'guides/formats' },
            { slug: 'guides/snapshots' },
          ],
        },
        { label: 'Reference', items: [{ slug: 'reference/api' }] },
        { label: 'Live demo', slug: 'demo' },
      ],
    }),
  ],
  vite: {
    resolve: {
      // The demo runs the package source, so edits to the hook hot-reload here.
      alias: { 'use-media-recording': new URL('../src/index.ts', import.meta.url).pathname },
      // Two copies of React give `_jsxDEV is not a function`; the workspace hoists one, this enforces it.
      dedupe: ['react', 'react-dom'],
    },
  },
});
