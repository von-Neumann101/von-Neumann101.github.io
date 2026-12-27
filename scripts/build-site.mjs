// Only index the rendered public site. This runs before the Pages artifact is uploaded.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { parse } from 'parse5';
import * as pagefind from 'pagefind';
import { pageAssets } from './page-assets.mjs';
import { noteImages } from './note-images.mjs';

const output = 'dist';
const files = new Set((await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile())
  .map(file => '/' + relative(output, join(file.parentPath, file.name)).split(sep).join('/')));
const pages = new Map();
const errors = [];
const variants = await noteImages(output, files);
const assets = await pageAssets(output, files, variants);

async function inspect(file, html) {
  const info = { ids: new Set(), links: [], canonicals: [], html };
  const page = assets(file, html);
  function visit(node) {
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    page.visit(node, attrs);
    if (attrs.id) info.ids.add(attrs.id);
    if (attrs['data-index'] && attrs.class?.split(' ').includes('note-search')) {
      info.catalog = attrs['data-index'];
    }
    if (node.tagName === 'html') info.lang = attrs.lang;
    if (node.tagName === 'main' && 'data-pagefind-body' in attrs) info.public = true;
    if (node.tagName === 'link' && attrs.rel === 'canonical') info.canonicals.push(attrs.href);
    if (attrs.href) info.links.push(attrs.href);
    if (attrs.src) info.links.push(attrs.src);
    if (attrs.id === 'cmd-data') {
      const { items } = JSON.parse(node.childNodes[0].value);
      for (const item of items) if (item.href) info.links.push(item.href);
    }
    // Template content includes the homepage's mathematical readout.
    for (const child of node.content?.childNodes ?? node.childNodes ?? []) visit(child);
  }
  visit(parse(html, { sourceCodeLocationInfo: true }));
  if (!info.public) return;
  info.html = await page.apply();
  if (info.html !== html) await writeFile(join(output, file), info.html);
  const path = file.replace(/index\.html$/, '');
  if (info.canonicals.length !== 1) throw new Error(`Expected one canonical URL in ${file}`);
  pages.set(path, { ...info, canonical: new URL(info.canonicals[0]) });
}

for (const file of files) {
  if (file.endsWith('.html')) await inspect(file, await readFile(join(output, file), 'utf8'));
}

const home = pages.get('/');
if (!home) throw new Error('Missing public homepage');
for (const [path, page] of pages) {
  const canonical = new URL(path, home.canonical.origin);
  if (page.canonical.href !== canonical.href) errors.push(`${path} has canonical ${page.canonical}`);
  for (const href of new Set(page.links)) {
    const target = new URL(href, canonical);
    if (target.origin !== canonical.origin) continue;
    const name = decodeURIComponent(target.pathname);
    const linked = pages.get(name.replace(/index\.html$/, ''));
    if (!linked && !files.has(name) && !files.has(name + 'index.html')) {
      errors.push(`${path} links to missing file ${href}`);
    } else if (linked && target.hash) {
      const id = decodeURIComponent(target.hash.slice(1).split(':~:')[0]);
      if (id && !linked.ids.has(id)) errors.push(`${path} links to missing anchor ${href}`);
    }
  }
}
// A stale Markdown cache must never publish a search link with no target.
const posts = new Set([...pages.keys()].filter(url => url.startsWith('/blog/') && url !== '/blog/'));
if (posts.size) {
  const catalog = pages.get('/blog/')?.catalog;
  if (!files.has(catalog)) throw new Error('Missing blog index');
  const notes = JSON.parse(await readFile(join(output, catalog), 'utf8'));
  let count = 0;
  for (const { url, blocks } of notes) {
    if (!posts.delete(url)) throw new Error('Duplicate or nonpublic note: ' + url);
    const seen = new Set();
    for (const [id, text] of blocks) {
      if (!text || seen.has(id) || !pages.get(url).ids.has(id)) errors.push('Invalid passage ' + url + '#' + id);
      seen.add(id);
      count++;
    }
  }
  if (posts.size) errors.push('Unindexed notes: ' + [...posts].join(', '));
  console.log(`Checked ${count} search anchors in ${notes.length} public notes.`);
}
if (errors.length) throw new Error(errors.join('\n'));
console.log(`Checked canonical URLs, internal links and anchors on ${pages.size} public pages.`);

function checked(result) {
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  return result;
}

try {
  // Keep one searchable corpus across locales. The extended Chinese tokenizer
  // handles unspaced Chinese as well as space-separated Latin words.
  const bilingual = [...pages.values()].some(page => page.lang === 'zh');
  const { index } = checked(await pagefind.createIndex({
    forceLanguage: bilingual ? 'zh' : 'en',
    excludeSelectors: [
      'button', 'nav', '.toc-rail', '.katex-html', 'annotation', '.pub-list', '.post-list',
      '.hero-visual', '.paper-cta', '.back-link', '.filter-group',
    ],
  }));
  for (const [path, page] of pages) {
    checked(await index.addHTMLFile({ url: encodeURI(path), content: page.html }));
  }
  // The palette supplies its own UI. Publish the runtime and search data
  // without the optional Pagefind UI kits and page highlighting scripts.
  const bundle = checked(await index.getFiles());
  for (const { path, content } of bundle.files) {
    if (/^pagefind-(?:(?:component-|modular-)?ui\.(?:css|js)|highlight\.js)$/.test(path)) continue;
    if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(path) || path.split('/').includes('..')) {
      throw new Error(`Unexpected search asset path: ${path}`);
    }
    const dest = join(output, 'pagefind', path);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, content);
  }
  console.log(`Built full-text search for ${pages.size} public pages.`);
} finally {
  await pagefind.close();
}
