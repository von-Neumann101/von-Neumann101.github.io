import { fold, spans, termsFor } from './terms';

let previous: HTMLElement | null = null;

function clearPassage() {
  previous?.classList.remove('search-target');
  CSS.highlights?.delete('query');
}

// Read only this article, including the source of equations and figure
// captions. A shared result opens without requesting the blog-wide index.
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  if (!(node instanceof HTMLElement)) return '';
  if (node.tagName === 'BUTTON') return '';
  if (node instanceof HTMLImageElement) return node.alt;
  if (node.tagName === 'BR') return ' ';
  if (node.classList.contains('katex')) return node.querySelector('annotation')?.textContent ?? '';
  return Array.from(node.childNodes, textOf).join('');
}

function highlight(target: HTMLElement, words: string[]) {
  clearPassage();
  previous = target;
  target.classList.add('search-target');

  // Ranges leave links, copy buttons, highlighted code and math markup intact.
  if (CSS.highlights && typeof Highlight === 'function') {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    const ranges = new Highlight();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.nodeValue || node.parentElement?.closest('.katex, button')) continue;
      for (const [start, end] of spans(node.nodeValue, words)) {
        const range = new Range();
        range.setStart(node, start);
        range.setEnd(node, end);
        ranges.add(range);
      }
    }
    CSS.highlights.set('query', ranges);
  }
  // Reserve image sizes in HTML and wait for font metrics before positioning.
  document.fonts.ready.then(() => {
    if (!target.classList.contains('search-target')) return;
    const large = target.offsetHeight > window.innerHeight - 160;
    target.scrollIntoView({ block: large ? 'start' : 'center' });
  });
}

export function locatePassage() {
  const params = new URLSearchParams(location.hash.slice(1));
  const query = params.get('q')?.slice(0, 160);
  const target = document.getElementById(params.get('at') ?? '');
  const tools = document.querySelector<HTMLElement>('.reader-find')!;
  const back = tools.querySelector<HTMLAnchorElement>('.search-return')!;
  const prev = tools.querySelector<HTMLButtonElement>('[data-prev-hit]')!;
  const next = tools.querySelector<HTMLButtonElement>('[data-next-hit]')!;
  const count = tools.querySelector<HTMLElement>('[data-page-position]')!;
  clearPassage();
  tools.hidden = true;
  if (!query || !target?.closest('.post-shell')) return;

  const words = termsFor(query);
  const selector = '#post-summary, .post-prose :is([id^="p-"], h1, h2, h3, h4, h5, h6)[id]';
  const passages = [...document.querySelectorAll<HTMLElement>(selector)].filter(el => {
    if (el === target) return true;
    const text = fold(textOf(el));
    return words.some(word => text.includes(word));
  });
  if (!passages.includes(target)) passages.unshift(target);

  back.querySelector('span')!.textContent = query;
  tools.hidden = false;
  function select(i: number) {
    const item = passages[i];
    if (!item) return;
    params.set('at', item.id);
    history.replaceState(history.state, '', '#' + params);
    const dest = new URLSearchParams({ q: params.get('q')!, note: location.pathname, at: item.id });
    if (params.has('in')) dest.set('in', params.get('in')!);
    back.href = '/blog/#' + dest;
    count.textContent = (i + 1) + ' / ' + passages.length;
    prev.disabled = i === 0;
    next.disabled = i === passages.length - 1;
    prev.onclick = () => select(i - 1);
    next.onclick = () => select(i + 1);
    highlight(item, words);
  }
  tools.querySelector<HTMLButtonElement>('[data-close-hits]')!.onclick = () => {
    history.replaceState(history.state, '', '#' + encodeURIComponent(previous!.id));
    tools.hidden = true;
    clearPassage();
  };
  select(passages.indexOf(target));
}
