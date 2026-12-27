import { fold, groupsFor, termsFor } from './terms';
import { createPreview, highlighted } from './preview';
import { initArchive } from './archive';
import type { Answer, Match, Reply, Request, SearchNote } from './types';

export function initSearch(root: HTMLElement) {
  const field = root.querySelector<HTMLInputElement>('#find-note')!;
  const clear = root.querySelector<HTMLButtonElement>('.reset-query')!;
  const results = root.querySelector<HTMLElement>('#note-results')!;
  const status = root.querySelector<HTMLElement>('[data-summary]')!;
  const hints = root.querySelector<HTMLElement>('.find-keys')!;
  const body = root.querySelector<HTMLElement>('.find-body')!;
  const list = root.querySelector<HTMLElement>('.find-notes')!;
  const scope = root.querySelector<HTMLElement>('.find-scope')!;
  const series = scope.querySelector('select')!;
  const message = root.querySelector<HTMLElement>('.find-message')!;
  const archive = document.getElementById('blog-archive')!;
  const directory = initArchive(archive, series, field);
  const mobile = window.matchMedia('(max-width: 760px)');
  const preview = createPreview(root, remember);
  let notes: SearchNote[] = [];
  let matches: Match[] = [];
  let options: HTMLButtonElement[] = [];
  let query = '', words: string[] = [];
  let current = 0, revision = 0, timer = 0;
  let restoreNote = '', restoreAnchor = '', restoreHit: number | undefined;
  let loading: Promise<void> | undefined;
  let worker: Worker | undefined;
  let fallback: ReturnType<typeof import('./engine').createSearch> | undefined;
  let pending: Request | undefined;
  let busy = false;
  let openWhenReady = false;

  function save() {
    clearTimeout(timer);
    const params = new URLSearchParams({ q: query });
    if (series.value) params.set('in', series.value);
    const match = matches[current];
    if (match && (current || preview.active !== match.best)) {
      params.set('note', notes[match.doc].url);
      params.set('hit', String(preview.active));
    }
    const hash = query ? '#' + params : directory.hash();
    if (location.hash !== hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
  }

  function remember() {
    clearTimeout(timer);
    timer = window.setTimeout(save, 120);
  }

  function placePreview() {
    if (mobile.matches) options[current]?.after(preview.el);
    else if (preview.el.parentElement !== body) body.append(preview.el);
  }

  function choose(i: number, hit?: number) {
    if (!matches[i]) return;
    const previous = options[current];
    if (previous) {
      previous.setAttribute('aria-pressed', 'false');
      previous.tabIndex = -1;
    }
    current = i;
    const button = options[i];
    button.setAttribute('aria-pressed', 'true');
    button.tabIndex = 0;
    placePreview();
    const match = matches[i];
    preview.show(notes[match.doc], match, query, words, hit);
    if (!mobile.matches) {
      if (i === 0) list.scrollTop = 0;
      else if (button.offsetTop < list.scrollTop) list.scrollTop = button.offsetTop;
      else if (button.offsetTop + button.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = button.offsetTop + button.offsetHeight - list.clientHeight;
    }
    remember();
  }

  function show(answer: Answer) {
    const counts = new Map<string, number>();
    for (const match of answer.matches) {
      const source = notes[match.doc].series;
      counts.set(source, (counts.get(source) ?? 0) + 1);
    }
    scope.hidden = !series.value && counts.size < 2;
    for (const option of series.options) {
      if (!option.value) continue;
      const count = counts.get(option.value) ?? 0;
      option.disabled = !count && option.value !== series.value;
      option.textContent = option.value + ' (' + count + ')';
    }
    matches = series.value ? answer.matches.filter(m => notes[m.doc].series === series.value) : answer.matches;
    const total = matches.reduce((sum, item) => sum + (item.hits[0] === -2 ? 0 : item.hits.length), 0);
    const detail = total ? ' · ' + total + (total === 1 ? ' passage' : ' passages') : '';
    status.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' post' : ' posts') + detail
      : 'No matching posts';
    body.hidden = hints.hidden = !matches.length;
    message.hidden = !!matches.length;
    if (!matches.length) {
      if (answer.matches.length) {
        const btn = document.createElement('button');
        btn.textContent = 'Search all categories';
        btn.onclick = () => { directory.restore(''); update(); };
        message.replaceChildren('No matches in this category. ', btn);
      } else if (answer.suggestion) {
        const btn = document.createElement('button');
        btn.textContent = answer.suggestion;
        btn.onclick = () => { field.value = btn.textContent!; field.focus(); update(); };
        message.replaceChildren('Did you mean ', btn, '?');
      } else {
        message.textContent = 'Try fewer words, a term in Chinese, or a section title.';
      }
    } else {
      options = matches.map(({ doc, hits }, i) => {
        const note = notes[doc];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'find-option';
        button.setAttribute('aria-controls', 'match-preview');
        button.setAttribute('aria-pressed', 'false');
        button.tabIndex = -1;
        const title = document.createElement('strong');
        title.append(highlighted(note.title, words));
        const source = document.createElement('small');
        source.textContent = note.series + (note.part ? ' · ' + String(note.part).padStart(2, '0') : '');
        const count = document.createElement('small');
        count.className = 'tabular';
        count.hidden = hits[0] === -2;
        count.textContent = String(hits.length);
        count.title = hits.length === 1 ? '1 passage' : hits.length + ' passages';
        button.append(title, source, count);
        button.onclick = () => {
          choose(i);
          if (mobile.matches) button.scrollIntoView({ block: 'start' });
        };
        return button;
      });
      list.replaceChildren(...options);
      const index = matches.findIndex(m => notes[m.doc].url === restoreNote);
      if (index >= 0 && restoreAnchor) {
        const match = matches[index];
        const anchor = restoreAnchor;
        const found = match.hits.findIndex(i => i < 0 ? anchor.startsWith('post-') : notes[match.doc].blocks[i][0] === anchor);
        if (found >= 0) restoreHit = found;
      }
      choose(Math.max(0, index), index >= 0 ? restoreHit : undefined);
      if (mobile.matches && index > 0) options[index].scrollIntoView({ block: 'start' });
    }
    restoreNote = restoreAnchor = '';
    restoreHit = undefined;
    results.setAttribute('aria-busy', 'false');
    if (openWhenReady && matches.length) preview.open();
    openWhenReady = false;
  }

  // Keep the directory usable immediately on a slow or interrupted first fetch.
  function quickResults(failed = false) {
    status.textContent = failed ? 'Full text unavailable' : 'Loading full text…';
    message.hidden = false;
    message.replaceChildren();
    const groups = groupsFor(query);
    for (const row of archive.querySelectorAll<HTMLAnchorElement>('.post-row:not([hidden])')) {
      const key = fold(row.querySelector('.post-content')!.textContent ?? '');
      if (!groups.length || !groups.every(group => group.some(w => key.includes(w)))) continue;
      if (series.value && !row.closest('.post-group[open]')) continue;
      const link = document.createElement('a');
      link.href = row.href;
      link.textContent = row.querySelector('.post-title')!.textContent!;
      message.append(link);
    }
    if (failed) {
      const btn = document.createElement('button');
      btn.textContent = 'Retry full search';
      btn.onclick = () => update();
      message.append(btn);
      results.setAttribute('aria-busy', 'false');
    }
  }

  function dispatch() {
    if (!pending || busy || !notes.length) return;
    if (worker) {
      busy = true;
      worker.postMessage(pending);
    } else if (fallback) {
      const { query, language } = pending;
      pending = undefined;
      show(fallback(query, language));
    }
  }

  function failed() {
    worker?.terminate();
    worker = undefined;
    notes = [];
    loading = undefined;
    busy = false;
    if (query) quickResults(true);
  }

  async function withoutWorker() {
    try {
      const { createSearch } = await import('./engine');
      fallback = createSearch(notes);
      dispatch();
    } catch { failed(); }
  }

  function warm() {
    if (loading) return;
    // Start the two static resources together, and clone the corpus only once.
    try {
      worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        busy = false;
        if (data.id !== revision) {
          dispatch();
          return;
        }
        pending = undefined;
        show(data);
      };
      worker.onerror = event => {
        event.preventDefault();
        worker?.terminate();
        worker = undefined;
        busy = false;
        if (notes.length) void withoutWorker();
      };
    } catch { worker = undefined; }
    loading = fetch(root.dataset.index!)
      .then(response => {
        if (!response.ok) throw new Error('Missing search index');
        return response.json();
      })
      .then(data => {
        if (!Array.isArray(data) || !data.length) throw new Error('Empty search index');
        notes = data;
        if (worker) {
          worker.postMessage(notes);
          dispatch();
        } else void withoutWorker();
      }).catch(failed);
  }

  function update() {
    query = field.value.trim();
    words = termsFor(query);
    revision++;
    openWhenReady = false;
    pending = undefined;
    matches = [];
    archive.hidden = !!query;
    results.hidden = clear.hidden = !query;
    root.querySelector('kbd')!.hidden = !!query;
    remember();
    if (!query) {
      body.hidden = hints.hidden = message.hidden = scope.hidden = true;
      return;
    }
    results.setAttribute('aria-busy', 'true');
    const language = archive.querySelector<HTMLButtonElement>('[data-lang-filter][aria-pressed=true]')?.dataset.langFilter ?? 'all';
    pending = { id: revision, query, language };
    warm();
    if (!notes.length) quickResults();
    else dispatch();
  }

  function reset() {
    field.value = '';
    update();
    save();
    field.focus({ preventScroll: true });
  }

  function restore() {
    const params = new URLSearchParams(location.hash.slice(1));
    const text = params.get('q')?.slice(0, 160) || '';
    directory.restore(text ? params.get('in') ?? '' : null);
    if (!text && !query) return;
    restoreNote = params.get('note') ?? '';
    restoreAnchor = params.get('at') ?? '';
    restoreHit = Number(params.get('hit')) || 0;
    field.value = text;
    update();
  }

  root.querySelector('.find-line')!.addEventListener('pointerenter', warm, { once: true });
  field.addEventListener('focus', warm);
  field.addEventListener('input', event => {
    if (!(event as InputEvent).isComposing) update();
  });
  field.addEventListener('compositionend', () => { if (query !== field.value.trim()) update(); });
  clear.onclick = reset;
  series.onchange = () => { directory.sync(); update(); save(); };
  mobile.addEventListener('change', placePreview);
  window.addEventListener('hashchange', restore);
  root.addEventListener('click', event => {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    if (link.classList.contains('find-passage')) {
      const index = Number(link.dataset.hit);
      if (Number.isInteger(index) && index !== preview.active) preview.select(index);
    }
    save();
  });
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (event.key === '/' && !target.closest('input,textarea,select,[contenteditable]')) {
      event.preventDefault();
      field.focus({ preventScroll: true });
      if (field.getBoundingClientRect().top < 92) root.scrollIntoView({ block: 'start' });
      field.select();
    }
    if (!root.contains(target)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (field.value) reset();
      else field.blur();
      return;
    }
    if (target !== field && !target.matches('.find-option')) return;
    if (event.key === 'Enter' && pending && loading) {
      event.preventDefault();
      openWhenReady = true;
      return;
    }
    if (!matches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      choose((current + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
      if (target !== field) options[current].focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      preview.open();
    }
  });
  restore();
}
