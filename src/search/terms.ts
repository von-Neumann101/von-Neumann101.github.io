// The worker and the two highlight surfaces must agree on offsets, even
// for full-width letters, different dash characters and mathematical text.
const greek: Record<string, string> = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', θ: 'theta', λ: 'lambda',
  μ: 'mu', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'phi', ω: 'omega',
};

export function fold(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[\s_\\{}‐‑–—-]+/g, '')
    .replace(/[αβγδεθλμπρστφω]/g, char => greek[char]);
}

// Unquoted course terminology can occur in either language. Never translate
// arbitrary text or expand a quoted literal.
const equivalents = [
  ['attention', '注意力'], ['self-attention', '自注意力'], ['attention head', '注意力头'],
  ['residual stream', '残差流'], ['induction head', '归纳头'], ['superposition', '叠加'],
  ['flow matching', '流匹配'], ['diffusion model', '扩散模型'], ['latent space', '潜空间'],
  ['tokenization', '分词'], ['arithmetic intensity', '算术强度'], ['reward model', '奖励模型'],
  ['multi-head attention', '多头注意力'], ['reinforcement learning', '强化学习'],
  ['moe', 'mixture of experts', '混合专家'], ['bpe', 'byte pair encoding', '字节对编码'],
  ['vae', 'variational autoencoder', '变分自编码器'], ['lora', '低秩适配'],
  ['rope', 'rotary position embedding', '旋转位置编码'],
];
const glossary = new Map<string, string[]>();
for (const entry of equivalents) {
  const forms = entry.map(fold);
  for (const form of forms) glossary.set(form, [form, ...forms.filter(s => s !== form)]);
}

export function groupsFor(query: string, quoted?: Set<string>) {
  const whole = fold(query);
  const phrase = glossary.get(whole);
  if (phrase) return [phrase];
  const groups: string[][] = [];
  for (const part of query.slice(0, 160).matchAll(/["“]([^"”]+)["”]?|[^\s"“”]+/gu)) {
    const key = fold(part[1] ?? part[0]);
    if (key && part[1]) quoted?.add(key);
    if (!key || groups.some(g => g[0] === key)) continue;
    groups.push(part[1] ? [key] : (glossary.get(key) ?? [key]));
    if (groups.length === 12) break;
  }
  return groups;
}

export function termsFor(query: string) {
  return groupsFor(query).flat();
}

export type Span = [start: number, end: number];

// Only map offsets in snippets actually being shown, never the whole index.
export function spans(text: string, terms: string[]): Span[] {
  const key = fold(text);
  const indices: Span[] = [];
  for (const term of terms) {
    if (!term) continue;
    for (let p = key.indexOf(term); p >= 0; p = key.indexOf(term, p + term.length)) {
      indices.push([p, p + term.length]);
    }
  }
  if (!indices.length) return [];
  const offsets: number[] = [];
  for (let i = 0; i < text.length;) {
    const code = text.charCodeAt(i);
    // Latin letters and common Han ideographs keep one UTF-16 unit.
    if ((code > 32 && code < 127 && !'-_\\{}'.includes(text[i])) ||
        (code >= 0x4e00 && code <= 0x9fff)) {
      offsets.push(i++);
    } else {
      const char = String.fromCodePoint(text.codePointAt(i)!);
      for (let j = fold(char).length; j; j--) offsets.push(i);
      i += char.length;
    }
  }
  const out: Span[] = [];
  for (const [a, b] of indices.sort((x, y) => x[0] - y[0])) {
    const start = offsets[a], last = offsets[b - 1];
    if (last === undefined) continue;
    const end = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
    const prev = out.at(-1);
    if (prev && prev[1] > start) prev[1] = Math.max(prev[1], end);
    else out.push([start, end]);
  }
  return out;
}
