import { spans } from './terms';
import type { Match, SearchNote } from './types';

export function highlighted(text: string, words: string[], limit = Infinity) {
  const ranges = spans(text, words);
  const start = Math.max(0, Math.min(text.length - limit, (ranges[0]?.[0] ?? 0) - 45));
  const end = Math.min(text.length, start + limit);
  const content = document.createDocumentFragment();
  let offset = start;
  if (start > 0) content.append('…');
  for (const [from, to] of ranges) {
    if (from >= end) break;
    const mark = document.createElement('mark');
    mark.textContent = text.slice(from, Math.min(to, end));
    content.append(text.slice(offset, from), mark);
    offset = to;
  }
  content.append(text.slice(offset, end), end < text.length ? '…' : '');
  return content;
}

function passage(note: SearchNote, index: number, query: string, words: string[], scope: string) {
  const block = note.blocks[index];
  const kind = block?.[2];
  const id = block?.[0] ?? (index === -2 ? 'post-title' : 'post-summary');
  const link = document.createElement('a');
  link.className = 'find-passage';
  // Fragments stay in the browser. The server only sees the article path.
  const params = new URLSearchParams({ q: query, at: id });
  if (scope) params.set('in', scope);
  link.href = note.url + '#' + params;
  const label = document.createElement('small');
  const path: string[] = [];
  let depth = 7;
  for (let i = index; i >= 0 && path.length < 2; i--) {
    const [, name, level] = note.blocks[i];
    if (typeof level === 'number' && level < depth) {
      path.unshift(name);
      depth = level;
    }
  }
  let section = path.join('  ›  ') || (block ? 'Introduction' : 'Overview');
  if (index === -2) {
    const source = [note.title, note.series, ...note.tags].find(text => spans(text, words).length);
    if (source) section = 'Overview · ' + source;
  }
  const topic = document.createElement('span');
  topic.append(highlighted(section, words, 86));
  if (typeof kind === 'string') topic.append(' · ' + kind);
  label.append(topic);
  let text = block?.[1] ?? note.description;
  if (typeof kind === 'number') {
    let context = '';
    const child = note.blocks[index + 1]?.[2];
    if (typeof child === 'number' && child > kind) {
      // An umbrella heading can lead straight into several subsections.
      const titles = [];
      for (let i = index + 1; i < note.blocks.length && titles.length < 4; i++) {
        const [, line, depth] = note.blocks[i];
        if (typeof depth !== 'number') continue;
        if (depth <= kind) break;
        if (depth === child) titles.push(line);
      }
      context = titles.join(' · ');
    } else {
      for (const [, line, type] of note.blocks.slice(index + 1, index + 4)) {
        if (typeof type === 'number' || context.length >= 65) break;
        context += (context ? ' ' : '') + line;
      }
    }
    if (context) text = context;
    else topic.textContent = path.at(-2) ?? 'Section';
  }
  link.append(label, highlighted(text, words, 148));
  return link;
}

export function createPreview(root: HTMLElement, remember: () => void) {
  const el = root.querySelector<HTMLElement>('#match-preview')!;
  const title = el.querySelector<HTMLAnchorElement>('.find-title')!;
  const locator = el.querySelector<HTMLElement>('.find-locator')!;
  const track = el.querySelector<HTMLElement>('.find-track')!;
  const position = el.querySelector<HTMLElement>('[data-position]')!;
  const list = el.querySelector<HTMLElement>('.find-passages')!;
  const prev = el.querySelector<HTMLButtonElement>('.previous-match')!;
  const next = el.querySelector<HTMLButtonElement>('.next-match')!;
  let points: number[] = [];
  let active = 0;
  const pageSize = 8;
  let start = -1;
  let render: (i: number) => HTMLAnchorElement;
  let links: HTMLAnchorElement[] = [];

  function more(index: number, text: string) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'more-passages';
    button.textContent = text;
    button.onclick = () => {
      select(index);
      links[active - start].focus({ preventScroll: true });
    };
    return button;
  }

  // The ruler includes every hit. Only build the excerpt window in view.
  function fill(offset: number) {
    start = offset;
    const end = Math.min(points.length, start + pageSize);
    links = Array.from({ length: end - start }, (_, i) => render(start + i));
    list.replaceChildren(...links);
    if (start > 0) list.prepend(more(start - 1, '↑ Earlier passages'));
    if (end < points.length) list.append(more(end, 'More passages ↓'));
  }

  function select(index: number, save = true) {
    if (!points.length) return;
    links[active - start]?.removeAttribute('aria-current');
    active = Math.min(points.length - 1, Math.max(Math.trunc(index), 0));
    const offset = Math.floor(active / pageSize) * pageSize;
    if (offset !== start) fill(offset);
    const item = links[active - start];
    item.setAttribute('aria-current', 'true');
    track.style.setProperty('--position', points[active] * 100 + '%');
    track.setAttribute('aria-valuenow', String(active + 1));
    track.setAttribute('aria-valuetext', 'Passage ' + (active + 1) + ' of ' + points.length);
    position.textContent = (active + 1) + ' / ' + points.length;
    prev.disabled = active === 0;
    next.disabled = active === points.length - 1;
    // Scroll just the excerpt column, never the input or the page.
    if (active === 0) list.scrollTop = 0;
    else list.scrollTop = item.offsetTop;
    if (save) remember();
  }

  function show(note: SearchNote, match: Match, query: string, words: string[], selected?: number) {
    title.href = note.url;
    title.querySelector('span')!.replaceChildren(highlighted(note.title, words));
    const size = note.blocks.length + 1;
    locator.hidden = match.hits[0] === -2;
    points = match.hits.map(i => (Math.max(-1, i) + 1.5) / size);
    track.setAttribute('aria-valuemax', String(points.length));
    track.querySelector('path')!.setAttribute('d',
      points.map(x => 'M' + (x * 1000).toFixed(2) + ' 5v12').join(''));
    const scope = root.querySelector<HTMLSelectElement>('.find-scope select')!.value;
    render = i => {
      const link = passage(note, match.hits[i], query, words, scope);
      link.dataset.hit = String(i);
      return link;
    };
    start = -1;
    select(selected ?? match.best, false);
  }

  function seek(event: PointerEvent) {
    const box = track.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const nearest = points.reduce((best, point, i) =>
      Math.abs(point - x) < Math.abs(points[best] - x) ? i : best, 0);
    if (nearest !== active) select(nearest);
  }

  track.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    track.setPointerCapture(event.pointerId);
    seek(event);
  });
  track.addEventListener('pointermove', event => {
    if (track.hasPointerCapture(event.pointerId)) seek(event);
  });
  track.addEventListener('keydown', event => {
    const moves: Record<string, number> = {
      ArrowLeft: active - 1, ArrowRight: active + 1, ArrowDown: active + 1, ArrowUp: active - 1,
      Home: 0, End: points.length - 1,
    };
    if (event.key === 'Enter') links[active - start]?.click();
    else if (Object.hasOwn(moves, event.key)) {
      event.preventDefault();
      select(moves[event.key]);
    }
  });
  prev.addEventListener('click', () => select(active - 1));
  next.addEventListener('click', () => select(active + 1));
  return { el, show, select, get active() { return active; }, open: () => links[active - start]?.click() };
}
