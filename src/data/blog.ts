import type { CollectionEntry } from 'astro:content';

type Post = CollectionEntry<'blog'>;

export function newestFirst(a: Post, b: Post) {
  return b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
    || (a.data.part ?? 0) - (b.data.part ?? 0)
    || a.id.localeCompare(b.id);
}

export function groupPosts(posts: Post[]) {
  const groups = new Map<string, Post[]>();
  for (const post of [...posts].sort(newestFirst)) {
    const key = post.data.series ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(post);
  }
  return Array.from(groups, ([series, entries]) => {
    if (series) entries.sort((a, b) => (a.data.part ?? 0) - (b.data.part ?? 0));
    // Keep existing article URLs while giving the renamed category its own anchor.
    const id = series === '论文笔记' ? 'paper-notes' : series ? entries[0].id.split('/')[0] : 'notes';
    const featured = entries.filter(post => post.data.featured);
    return { id, series, entries, featured };
  }).sort((a, b) => Number(b.featured.length > 0) - Number(a.featured.length > 0));
}

export function readingMinutes(body = '') {
  const text = body.replace(/<[^>\n]+>/g, '');
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const words = text.replace(/[\u4e00-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(cjk / 320 + words / 210));
}
