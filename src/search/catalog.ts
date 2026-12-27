import { render, type CollectionEntry } from 'astro:content';
import { createHash } from 'node:crypto';
import type { SearchNote } from './types';

export async function catalog(entries: CollectionEntry<'blog'>[]) {
  const notes = await Promise.all(entries.filter(post => !post.data.draft)
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))
    .map(async post => {
      const { remarkPluginFrontmatter } = await render(post);
      const blocks = remarkPluginFrontmatter.blogPassages;
      if (!Array.isArray(blocks)) throw new Error('Missing search passages for ' + post.id);
      const { title, series, description, tags, part, lang } = post.data;
      return {
        url: '/blog/' + post.id + '/', title, series: series ?? 'Research notes',
        part, lang, description, tags, blocks,
      } satisfies SearchNote;
    }));
  const body = JSON.stringify(notes);
  const version = createHash('sha256').update(body).digest('hex').slice(0, 16);
  return { body, version };
}
