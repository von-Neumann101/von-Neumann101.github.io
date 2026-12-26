import type { CollectionEntry } from 'astro:content';

type Post = CollectionEntry<'blog'>;

// On a shared publication date, surface each course's first lesson before its second.
export function newestFirst(a: Post, b: Post) {
  return b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
    || (a.data.part ?? 0) - (b.data.part ?? 0)
    || a.id.localeCompare(b.id);
}

export function groupPosts(posts: Post[]) {
  const groups = new Map<string, Post[]>();
  for (const post of posts.sort(newestFirst)) {
    const key = post.data.series ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(post);
  }
  return Array.from(groups, ([series, entries]) => {
    if (series) entries.sort((a, b) => (a.data.part ?? 0) - (b.data.part ?? 0));
    return { series, entries };
  });
}

export function readingMinutes(body = '') {
  const text = body.replace(/<[^>\n]+>/g, '');
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const words = text.replace(/[\u4e00-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(cjk / 320 + words / 210));
}
