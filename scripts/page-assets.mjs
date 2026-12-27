import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseAst } from 'vite';

// Follow static ES imports only. Never preload a search worker, the query
// catalog, Pagefind, or the optional article highlighter on a normal visit.
export async function pageAssets(output, files, variants) {
  const imports = new Map();
  const styles = new Map();
  for (const path of files) {
    if (!path.startsWith('/_astro/')) continue;
    if (path.endsWith('.css')) {
      const css = await readFile(join(output, path), 'utf8');
      // Inlining must not change how relative asset references resolve.
      const relative = [...css.matchAll(/url\(\s*["']?([^\s"')]+)/gi)]
        .some(([, url]) => !url.startsWith('/') && !url.startsWith('data:'));
      if (!relative && !/<\/style|@import/i.test(css)) styles.set(path, css);
    }
    if (path.endsWith('.js')) {
      const { body } = parseAst(await readFile(join(output, path), 'utf8'));
      const deps = [];
      for (const node of body) {
        if (!node.source || !['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)) continue;
        const url = new URL(node.source.value, 'https://local.invalid' + path);
        if (url.origin === 'https://local.invalid' && files.has(url.pathname)) deps.push(url.pathname);
      }
      imports.set(path, deps);
    }
  }

  return function page(file, html) {
    // Entry pages get a complete first paint without a CSS round trip.
    // Articles share external stylesheets across many consecutive visits.
    const landing = ['/index.html', '/blog/index.html', '/publications/index.html'].includes(file);
    const article = file.startsWith('/blog/') && !landing;
    const withoutMath = article && !html.includes('class="katex"');
    const modules = new Set();
    const edits = [];
    let headEnd, proseEnd;
    let firstImage = true, characters = 0;

    function preload(url) {
      if (modules.has(url) || !imports.has(url)) return;
      modules.add(url);
      for (const child of imports.get(url)) preload(child);
    }

    return {
      visit(node, attrs) {
        const loc = node.sourceCodeLocation;
        if (node.tagName === 'head') headEnd = loc?.endTag?.startOffset;
        if (node.tagName === 'script' && attrs.type === 'module') preload(attrs.src);
        if (landing && node.tagName === 'link' && attrs.rel === 'stylesheet' && !attrs.media && styles.has(attrs.href)) {
          edits.push([loc.startOffset, loc.endOffset, `<style>${styles.get(attrs.href)}</style>`]);
        }
        if (withoutMath && node.tagName === 'link' && attrs.rel === 'stylesheet' && /^\/_astro\/math\.[\w-]+\.css$/.test(attrs.href)) {
          edits.push([loc.startOffset, loc.endOffset, '']);
        }
        // Approximate the first screen from the opening text, not the bytes
        // of expanded KaTeX markup. Promote at most one figure per article.
        if (article && firstImage && attrs.class?.split(' ').includes('post-prose')) proseEnd = loc.endOffset;
        if (firstImage && proseEnd && loc?.startOffset < proseEnd) {
          if (node.nodeName === '#text') characters += node.value.length;
          if (node.tagName === 'img') {
            firstImage = false;
            if (characters < 180 && attrs.loading === 'lazy' && !attrs.fetchpriority) {
              const { startOffset, endOffset } = loc.attrs.loading;
              edits.push([startOffset, endOffset, 'loading="eager" fetchpriority="high"']);
            }
          }
        }
        if (node.tagName === 'img' && variants.has(attrs.src) && node.parentNode.tagName !== 'picture') {
          // Keep the original fallback, alt text, intrinsic size and loading hints.
          edits.push([loc.startOffset, loc.startOffset, `<picture><source type="image/webp" srcset="${variants.get(attrs.src)}">`]);
          edits.push([loc.endOffset, loc.endOffset, '</picture>']);
        }
      },
      apply() {
        const links = [...modules].map(url => `<link rel="modulepreload" href="${url}">`).join('');
        if (links && headEnd) edits.push([headEnd, headEnd, links]);
        let start = 0;
        const parts = [];
        for (const [from, to, replacement] of edits.sort((a, b) => a[0] - b[0])) {
          parts.push(html.slice(start, from), replacement);
          start = to;
        }
        return parts.join('') + html.slice(start);
      },
    };
  };
}
