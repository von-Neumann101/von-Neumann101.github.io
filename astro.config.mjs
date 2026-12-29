import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { unified, rehypeHeadingIds } from '@astrojs/markdown-remark';
import { blogPassages } from './scripts/blog-passages.mjs';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

// The installed MDX integration reads plugin lists directly, while Astro's
// Markdown renderer accepts a unified processor. Keep both paths in sync.
const math = { gfm: true, remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex, rehypeHeadingIds, blogPassages] };

export default defineConfig({
  site: 'https://von-neumann101.github.io',
  output: 'static',
  trailingSlash: 'always',
  redirects: { '/blog/ai-related/12-reflections/': '/blog/#essays' },
  // Only marked internal links participate. Astro falls back to a normal
  // prefetch on browsers without the Speculation Rules API.
  prefetch: { defaultStrategy: 'hover' },
  experimental: { clientPrerender: true },
  integrations: [mdx(math), sitemap()],
  markdown: {
    processor: unified(math),
    shikiConfig: {
      themes: {
        light: 'github-light-default',
        dark: 'github-dark-default',
      },
      defaultColor: false,
      wrap: false,
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
