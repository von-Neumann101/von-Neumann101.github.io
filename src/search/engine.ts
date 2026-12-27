import { fold, groupsFor } from './terms';
import type { Answer, Match, SearchNote } from './types';

// A two-code-unit key fits in one integer. Posting lists are sorted and
// duplicate-free because documents are visited in order.
const pair = (s: string, i: number) => s.charCodeAt(i) * 65536 + s.charCodeAt(i + 1);

export function createSearch(notes: SearchNote[]) {
  const grams = new Map<number, number[]>();
  const vocabulary = new Map<string, string>();
  const docs = notes.map((note, doc) => {
    const title = fold(note.title);
    const meta = fold([note.series, ...note.tags].join('\n'));
    const rows = [fold(note.description), ...note.blocks.map(([, text]) => fold(text))];
    for (const text of [title, meta, ...rows]) {
      for (let i = 0; i < text.length - 1; i++) {
        const key = pair(text, i);
        const list = grams.get(key);
        if (!list) grams.set(key, [doc]);
        else if (list.at(-1) !== doc) list.push(doc);
      }
    }
    for (const s of [note.title, ...note.blocks.map(b => b[1])]) {
      for (const word of s.match(/[a-zA-Z][a-zA-Z0-9]{3,28}/g) ?? []) {
        vocabulary.set(word.toLowerCase(), word);
      }
    }
    return { title, meta, rows, all: [title, meta, ...rows].join('\n') };
  });
  const allDocs = docs.map((_, i) => i);

  function candidates(words: string[]) {
    // Read only the shortest posting list. Exact substring verification
    // below also covers one-character searches and unsegmented Chinese.
    let ids = allDocs;
    for (const word of words) {
      for (let i = 0; i < word.length - 1; i++) {
        const list = grams.get(pair(word, i));
        if (!list) return [];
        if (list.length < ids.length) ids = list;
      }
    }
    return ids;
  }

  return (query: string, language = 'all'): Answer => {
    const quoted = /["“]/.test(query) ? new Set<string>() : undefined;
    const groups = groupsFor(query, quoted);
    if (!groups.length) return { matches: [] };
    const phrase = groups.map(g => g[0]).join('');
    const exact = groups.filter(g => g.length === 1).map(g => g[0]);
    const relevant = exact.length ? candidates(exact)
      : new Set(groups[0].flatMap(word => candidates([word])));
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
