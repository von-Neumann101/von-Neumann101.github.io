import { fold, groupsFor } from './terms';
import type { Answer, Match, SearchNote } from './types';

// Each bit represents one article. A bucket can contain several UTF-16
// pairs; collisions only add candidates, which are checked against the text.
// One 64 KiB table per 32 articles, with no per-pair arrays or map entries.
const buckets = 1 << 14;
const pair = (s: string, i: number) =>
  (s.charCodeAt(i) * 257 ^ s.charCodeAt(i + 1)) & (buckets - 1);

export function createSearch(notes: SearchNote[]) {
  const grams = new Uint32Array(Math.ceil(notes.length / 32) * buckets);
  const vocabulary = new Map<string, string>();
  const docs = notes.map((note, doc) => {
    const title = fold(note.title);
    const meta = fold([note.series, ...note.tags].join('\n'));
    const rows = [fold(note.description), ...note.blocks.map(([, text]) => fold(text))];
    const offset = (doc >>> 5) * buckets;
    const bit = 1 << (doc & 31);
    for (const text of [title, meta, ...rows]) {
      for (let i = 0; i < text.length - 1; i++) grams[offset + pair(text, i)] |= bit;
    }
    for (const s of [note.title, ...note.blocks.map(b => b[1])]) {
      for (const word of s.match(/[a-zA-Z][a-zA-Z0-9]{3,28}/g) ?? []) {
        vocabulary.set(word.toLowerCase(), word);
      }
    }
    return { title, meta, rows, all: [title, meta, ...rows].join('\n') };
  });

  function candidates(groups: string[][]) {
    const ids: number[] = [];
    for (let base = 0; base < docs.length; base += 32) {
      const offset = (base >>> 5) * buckets;
      let mask = -1 >>> Math.max(0, base + 32 - docs.length);
      // Intersect the query terms, union the translations of each term.
      // Single-character terms pass straight through to exact matching.
      for (const group of groups) {
        let any = 0;
        for (const word of group) {
          let wordMask = mask;
          for (let i = 0; i < word.length - 1 && wordMask; i++) {
            wordMask &= grams[offset + pair(word, i)];
          }
          any |= wordMask;
        }
        mask = any;
        if (!mask) break;
      }
      while (mask) {
        ids.push(base + 31 - Math.clz32(mask & -mask));
        mask &= mask - 1;
      }
    }
    return ids;
  }

  return (query: string, language = 'all'): Answer => {
    const quoted = /["“]/.test(query) ? new Set<string>() : undefined;
    const groups = groupsFor(query, quoted);
    if (!groups.length) return { matches: [] };
    const phrase = groups.map(g => g[0]).join('');
    const relevant = candidates(groups);
    const ranked: (Match & { score: number })[] = [];
    for (const doc of relevant) {
      const note = notes[doc];
      if (language !== 'all' && language !== note.lang) continue;
      const { title, meta, rows, all } = docs[doc];
      if (!groups.every(group => group.some(term => all.includes(term)))) continue;

      // A quoted phrase must appear in a visible field, even if a hidden
      // topic label or the series name also matches it.
      if (quoted && ![...quoted].every(w => title.includes(w) || rows.some(row => row.includes(w)))) continue;

      const hits: number[] = [];
      let best = 0, peak = 0;
      for (let i = 0; i < rows.length; i++) {
        const text = rows[i];
        let found = 0;
        for (const group of groups) if (group.some(term => text.includes(term))) found++;
        if (!found) continue;
        const score = found * 24 + (text.includes(phrase) ? 12 : 0)
          + (typeof note.blocks[i - 1]?.[2] === 'number' ? 10 : 0) + (text === phrase ? 7 : 0)
          - (i === 0 ? 5 : 0);
        if (score > peak) {
          best = hits.length;
          peak = score;
        }
        hits.push(i - 1);
      }
      if (!hits.length) hits.push(-2);
      const score = peak + (title === phrase ? 160 : title.includes(phrase) ? 90 : 0)
        + groups.reduce((s, [w]) => s + (title.includes(w) ? 30 : meta.includes(w) ? 6 : 0), 0)
        + Math.min(9, Math.log2(hits.length) * 2);
      ranked.push({ doc, hits, best, score });
    }
    ranked.sort((a, b) => b.score - a.score || a.doc - b.doc);
    if (!ranked.length && groups.length === 1 && !/["“”]/.test(query) && /^[a-z0-9]{4,28}$/.test(phrase)) {
      for (const [key, suggestion] of vocabulary) {
        if (oneEdit(phrase, key)) return { matches: [], suggestion };
      }
    }
    return { matches: ranked };
  };
}

// Suggest a single typo or transposition only after a miss. Never silently
// change a technical query into a different term.
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
