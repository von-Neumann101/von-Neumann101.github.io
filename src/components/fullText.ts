// Pagefind builds these browser assets from the rendered site, after Vite
// has finished. No search engine, worker or index is needed on first paint.
interface Match {
  url: string;
  meta: { title?: string };
  plain_excerpt: string;
}

interface Pagefind {
  preload(query: string): Promise<void>;
  search(query: string): Promise<{ results: { data(): Promise<Match> }[] }>;
}

const moduleUrl = '/pagefind/pagefind.js';
let segmenter: Intl.Segmenter | undefined;

export async function fullText(query: string, current: () => boolean) {
  // Overlap the typing pause with the module, Wasm and index downloads.
  // Superseded queries never need to fetch document excerpts.
  const pause = new Promise<void>(resolve => setTimeout(resolve, 50));
  const engine: Pagefind = await import(/* @vite-ignore */ moduleUrl);
  if (!current()) return [];
  // Unquoted single terms may match a shorter indexed prefix such as a
  // one-letter variable. Keep keyword combinations and user quotes intact.
  // Pagefind segments queries by document language. Chinese phrases must
  // also use word boundaries when entered from an English page.
  let term = query;
  if (/\p{Script=Han}/u.test(query) && typeof Intl.Segmenter === 'function') {
    const words = segmenter ??= new Intl.Segmenter('zh', { granularity: 'word' });
    term = query.replace(/\p{Script=Han}+/gu, part =>
      Array.from(words.segment(part), word => word.segment).join(' '));
  }
  const expression = /[\s"]/.test(query) ? term : `"${term}"`;
  await Promise.all([pause, engine.preload(expression)]);
  if (!current()) return [];
  const { results } = await engine.search(expression);
  if (!current()) return [];
  const matches = await Promise.all(results.slice(0, 8).map(hit => hit.data()));
  if (!current() || !matches.length) return [];
  const decoder = document.createElement('textarea');
  return matches.flatMap(hit => {
    const url = new URL(hit.url, location.origin);
    if (url.origin !== location.origin || !hit.meta.title) return [];
    // Pagefind's plain excerpts are entity-encoded. Decode in an inert
    // textarea, then render title and excerpt as text nodes in the palette.
    decoder.innerHTML = hit.plain_excerpt;
    return [{
      group: 'Full text',
      title: hit.meta.title,
      subtitle: decoder.value,
      href: url.pathname + url.hash,
      keywords: '',
    }];
  });
}
