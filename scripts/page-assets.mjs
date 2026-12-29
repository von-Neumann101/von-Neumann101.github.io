import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseAst } from 'vite';
import { fontAssets } from './font-assets.mjs';

// Follow static ES imports only. Never preload a search worker, the query
// catalog, Pagefind, or the optional article highlighter on a normal visit.
export async function pageAssets(output, files, variants) {
  const imports = new Map();
  const standalone = new Map();
  const styles = new Map();
  const fonts = await fontAssets(output, files);

  // A visit to the next article can reuse the reader and math styles.
  // Keep the latter optional and its fonts reusable on the paper page.
  async function sharedStyles(css) {
    const hash = createHash('sha256').update(css).digest('hex').slice(0, 16);
    const path = '/_astro/reader-' + hash + '.css';
    if (!files.has(path)) {
      await writeFile(join(output, path), css);
      files.add(path);
    }
    return `<link rel="stylesheet" href="${path}">`;
  }
  for (const path of files) {
    if (!path.startsWith('/_astro/')) continue;
    if (path.endsWith('.css')) {
      const css = await readFile(join(output, path), 'utf8');
      // Inlining must not change how relative asset references resolve.
      const relative = [...css.matchAll(/url\(\s*["']?([^\s"')]+)/gi)]
        .some(([, url]) => !url.startsWith('/') && !url.startsWith('data:'));
      if (!relative && !/<\/style|@import/i.test(css)) {
        styles.set(path, css);
      }
    }
    if (path.endsWith('.js')) {
      const code = await readFile(join(output, path), 'utf8');
      const { body } = parseAst(code);
      // Only inline small self-contained modules. The manifold's temporary
      // worker uses a Blob URL. Imports and import.meta must keep their base.
      if (code.length < 16384 && !/\b(?:import|export)\b|<\/script|<!--/i.test(code)) {
        standalone.set(path, code);
      }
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
    const article = file.startsWith('/blog/') && file !== '/blog/index.html';
    const dates = file.startsWith('/blog/') && !/<(?:code|pre)\b/.test(html);
    const withoutMath = article && !html.includes('class="katex"');
    // With megabytes of expanded KaTeX, waiting for two stylesheets can
    // delay the first paint until much of the article has been parsed.
    // Stream those styles with the opening text. Shorter posts share the
    // cached reader sheets, which often weigh more than the post itself.
    const inlineReader = article && !withoutMath && html.length >= 1_000_000;
    const modules = new Set();
    const sheets = [];
    const classes = new Set();
    const hints = new Set();
    const edits = [];
    let headEnd, proseEnd;
    let firstImage = true, earlyMath = false, characters = 0;

    function fontHint(name, media = '') {
      const url = fonts.urls.get(name);
      const condition = media ? ` media="${media}"` : '';
      if (url) hints.add(`<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin="anonymous"${condition}>`);
    }

    function preload(url) {
      if (modules.has(url) || !imports.has(url)) return;
      modules.add(url);
      for (const child of imports.get(url)) preload(child);
    }

    return {
      visit(node, attrs) {
        const loc = node.sourceCodeLocation;
        if (attrs.class && (!article || inlineReader)) {
          for (const name of attrs.class.split(/\s+/)) classes.add(name);
        }
        if (node.tagName === 'head') headEnd = loc?.endTag?.startOffset;
        if (node.tagName === 'script' && attrs.type === 'module' && attrs.src) {
          const code = standalone.get(attrs.src);
          if (code && node.attrs.length === 2 && (file === '/index.html' || code.length < 3072)) {
            edits.push([loc.startOffset, loc.endOffset, `<script type="module">${code}</script>`]);
          } else preload(attrs.src);
        }
        if (node.tagName === 'link' && attrs.rel === 'preload' && attrs.as === 'font') {
          const small = fonts.face(attrs.href, dates);
          if (small) {
            const { startOffset, endOffset } = loc.attrs.href;
            edits.push([startOffset, endOffset, `href="${small.url}"`]);
          }
        }
        if (node.tagName === 'link' && attrs.rel === 'stylesheet' && !attrs.media) {
          const math = /^\/_astro\/math\.[\w-]+\.css$/.test(attrs.href);
          if (withoutMath && math) {
            edits.push([loc.startOffset, loc.endOffset, '']);
          } else if (styles.has(attrs.href)) {
            sheets.push({ css: styles.get(attrs.href), math, loc });
          }
        }
        // Approximate the first screen from the opening text, not the bytes
        // of expanded KaTeX markup. Promote at most one figure per article.
        if (article && firstImage && attrs.class?.split(' ').includes('post-prose')) proseEnd = loc.endOffset;
        if (firstImage && proseEnd && characters < 180 && loc?.startOffset < proseEnd) {
          if (node.nodeName === '#text') characters += node.value.length;
          if (attrs.class === 'katex') earlyMath = true;
          if (node.tagName === 'img') {
            firstImage = false;
            if (attrs.loading === 'lazy' && !attrs.fetchpriority) {
              const { startOffset, endOffset } = loc.attrs.loading;
              edits.push([startOffset, endOffset, 'loading="eager" fetchpriority="high"']);
              const preferred = variants.get(attrs.src);
              if (files.has(attrs.src) && !attrs.srcset && node.parentNode.tagName !== 'picture') {
                const href = (preferred ?? attrs.src).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
                hints.add(`<link rel="preload" as="image" href="${href}"${preferred ? ' type="image/webp"' : ''} fetchpriority="high">`);
              }
            }
          }
        }
        if (node.tagName === 'img' && variants.has(attrs.src) && node.parentNode.tagName !== 'picture') {
          // Keep the original fallback, alt text, intrinsic size and loading hints.
          edits.push([loc.startOffset, loc.startOffset, `<picture><source type="image/webp" srcset="${variants.get(attrs.src)}">`]);
          edits.push([loc.endOffset, loc.endOffset, '</picture>']);
        }
      },
      async apply() {
        // Merge adjacent styles only, in their original cascade order.
        for (let i = 0; i < sheets.length; i++) {
          const { math, loc } = sheets[i];
          let end = loc.endOffset, css = sheets[i].css;
          while (article && sheets[i + 1]?.math === math && !html.slice(end, sheets[i + 1].loc.startOffset).trim()) {
            css += sheets[++i].css;
            end = sheets[i].loc.endOffset;
          }
          const fixedMath = math && (inlineReader || file === '/index.html' || file.startsWith('/papers/'));
          const text = fonts.stylesheet(css, dates, article, fixedMath ? classes : undefined);
          edits.push([loc.startOffset, end, article && !inlineReader ? await sharedStyles(text) : `<style>${text}</style>`]);
        }
        // Reserve an early request for the opening figure when present.
        // Let CSS discover occasional delimiter and symbol faces on demand.
        if (file.startsWith('/papers/') && classes.has('katex')) {
          fontHint('Math');
          if (classes.has('mathnormal')) fontHint('MathLetters');
        } else if (article) {
          const openingFigure = hints.size > 0;
          if (dates) fontHint('Digits');
          // In the single-column mobile layout a later equation falls
          // below the fold. CSS can request its font without delaying text.
          if (!withoutMath && !openingFigure) fontHint('Math', earlyMath ? '' : '(min-width: 761px)');
        }
        const links = [...hints].join('') +
          [...modules].map(url => `<link rel="modulepreload" href="${url}">`).join('');
        if (links && headEnd) edits.push([headEnd, headEnd, links]);
        let start = 0;
        const parts = [];
        for (const [from, to, replacement] of edits.sort((a, b) => a[0] - b[0])) {
          if (from < start) throw new Error(`Overlapping asset edits in ${file}`);
          parts.push(html.slice(start, from), replacement);
          start = to;
        }
        return parts.join('') + html.slice(start);
      },
    };
  };
}
