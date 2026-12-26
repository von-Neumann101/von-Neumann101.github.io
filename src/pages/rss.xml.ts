import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';
import { newestFirst } from '../data/blog';
import { profile } from '../data/profile';

export async function GET(context: APIContext) {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(newestFirst);

  return rss({
    title: `${profile.name} · Research Blog`,
    description: profile.tagline,
    site: context.site ?? 'https://von-neumann101.github.io',
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/blog/${post.id}/`,
    })),
  });
}
