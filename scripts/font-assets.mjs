import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import postcss from 'postcss';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

// Match the actual input bytes. A font update must never pair a new font
// with a slice from an old version. In that case serve the vendor face.
export async function fontAssets(output, files) {
  const manifest = JSON.parse(await readFile('src/fonts/manifest.json', 'utf8'));
  const originals = new Map();
  const variants = new Map();
  const urls = new Map();
  for (const path of files) {
    if (path.startsWith('/_astro/') && path.endsWith('.woff2')) {
      originals.set(hash(await readFile(join(output, path))), path);
    }
  }

  await mkdir(join(output, '_astro'), { recursive: true });
  for (const [name, { source, hash: expected, range, coverage }] of Object.entries(manifest)) {
    const path = originals.get(source);
    if (!path) {
      console.warn(`Skipping unmatched ${name} font. Refresh with scripts/subset-fonts.py.`);
      continue;
    }
    const bytes = await readFile(`src/fonts/${name}.woff2`);
    if (hash(bytes) !== expected) throw new Error(`Invalid font subset: ${name}`);
    const url = `/_astro/${name}.${expected.slice(0, 16)}.woff2`;
    await writeFile(join(output, url), bytes);
    files.add(url);
    if (!variants.has(path)) variants.set(path, {});
    const key = name === 'Digits' ? 'dates' : 'regular';
    // Only the tiny symbol face rides with the shared reader styles.
    // Larger faces would hold up the entire first paint on slow links.
    const embedded = name === 'Symbols' ? 'data:font/woff2;base64,' + bytes.toString('base64') : url;
    variants.get(path)[key] = { url, range, coverage, embedded };
    urls.set(name, url);
  }

  function face(path, dates) {
    const options = variants.get(path);
    return (dates && options?.dates) || options?.regular;
  }

  // Keep the original rule as a fallback. The later face takes priority
  // only for the subset's exact code points, style and weight.
  function stylesheet(css, dates, reader, classes) {
    if (!css.includes('@font-face')) return css;
    const sheet = postcss.parse(css);
    if (classes) trimStaticMath(sheet, classes);
    sheet.walkAtRules('font-face', rule => {
      const src = rule.nodes.find(node => node.prop === 'src');
      const path = src?.value.match(/^url\(["']?([^"')]+\.woff2)["']?\)/)?.[1];
      const subset = face(path, dates);
      if (!subset) return;
      const range = rule.nodes.find(node => node.prop === 'unicode-range');
      if (subset.coverage) {
        if (range) range.value = subset.coverage;
        else rule.append({ prop: 'unicode-range', value: subset.coverage });
      }
      const small = rule.cloneAfter();
      small.walkDecls('src', decl => {
        const url = reader ? subset.embedded : subset.url;
        decl.value = 'url(' + url + ') format("woff2")';
      });
      small.walkDecls('unicode-range', decl => decl.remove());
      small.append({ prop: 'unicode-range', value: subset.range });
    });
    return sheet.toString();
  }

  return { face, stylesheet, urls };
}

// Only trim the inline styles of fixed, server-rendered formulas. Shared
// reader CSS supports any future note. Complex selectors stay untouched.
function trimStaticMath(sheet, classes) {
  const used = new Set();
  sheet.walkRules(rule => {
    const keep = rule.selectors.filter(selector => {
      if (!selector.startsWith('.katex') || /[\[\\(]/.test(selector)) return true;
      for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) {
        if (!classes.has(name)) return false;
      }
      return true;
    });
    if (!keep.length) rule.remove();
    else rule.selectors = keep;
  });
  sheet.walkDecls(/^font(-family)?$/, decl => {
    if (decl.parent.type !== 'rule') return;
    for (const name of decl.value.match(/KaTeX_\w+/g) ?? []) used.add(name);
  });
  sheet.walkAtRules('font-face', rule => {
    const family = rule.nodes.find(node => node.prop === 'font-family')?.value;
    if (family?.startsWith('KaTeX_') && !used.has(family)) rule.remove();
  });
}
