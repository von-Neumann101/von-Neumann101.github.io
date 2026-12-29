import { createHash } from 'node:crypto';

// Run on the same tree as Astro's heading IDs and KaTeX. Index the TeX
// annotation once, not the duplicated visual and accessible render trees.
function readable(node) {
  if (node.type === 'text') return node.value;
  if (node.type === 'raw') return node.value.match(/<img\b[^>]*\balt="([^"]*)"/i)?.[1] ?? '';
  // MDX keeps inline spans as JSX, including text in proof anchors and table headers.
  if (node.type === 'mdxJsxTextElement' && node.name === 'span') return node.children.map(readable).join('');
  if (node.type !== 'element') return '';
  if (node.tagName === 'img') return node.properties.alt ?? '';
  if (node.tagName === 'br' || node.tagName === 'wbr') return ' ';
  if (['script', 'style', 'button'].includes(node.tagName)) return '';
  if (node.properties.className?.includes('katex-html')) return '';
  if (node.tagName === 'semantics') {
    const tex = node.children.find(child => child.tagName === 'annotation');
    if (tex) return readable(tex);
  }
  return node.children.map(readable).join(['tr', 'pre', 'li'].includes(node.tagName) ? ' ' : '');
}

export function blogPassages() {
  return (tree, file) => {
    const passages = [];
    const ids = new Set();
    function visit(node) {
      if (node.type !== 'element') return;
      const heading = /^h[1-6]$/.test(node.tagName);
      if (heading || ['p', 'li', 'tr', 'pre'].includes(node.tagName)
          || node.properties.className?.includes('katex-display')) {
        const text = readable(node).replace(/\s+/g, ' ').trim();
        if (!text) return;
        if (!node.properties.id) {
          // Keep passage links stable if an unrelated paragraph is inserted.
          const base = 'p-' + createHash('sha256').update(text).digest('base64url').slice(0, 9);
          let id = base;
          for (let n = 2; ids.has(id); n++) id = base + '-' + n;
          node.properties.id = id;
        }
        const id = node.properties.id;
        ids.add(id);
        const kind = heading ? Number(node.tagName[1]) : node.tagName === 'pre' ? 'Code'
          : node.properties.className?.includes('katex-display') ? 'Equation'
          : node.children.some(c => c.tagName === 'img' || (c.type === 'raw' && c.value.includes('<img '))) ? 'Figure'
          : undefined;
        passages.push(kind ? [id, text, kind] : [id, text]);
        return;
      }
      for (const child of node.children) visit(child);
    }
    for (const node of tree.children) visit(node);
    file.data.astro.frontmatter.blogPassages = passages;
  };
}
