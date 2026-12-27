// Plain fragment links jump to the headings even without JavaScript.
// With scripting, browsing and passage search share the same series selection.
export function initArchive(archive: HTMLElement, series: HTMLSelectElement, field: HTMLInputElement) {
  const defaultHint = field.placeholder;
  const links = [...archive.querySelectorAll<HTMLAnchorElement>('[data-series]')];
  const groups = archive.querySelectorAll<HTMLElement>('[data-post-group]');
  const languages = archive.querySelectorAll<HTMLButtonElement>('[data-lang-filter]');
  const count = document.querySelector<HTMLElement>('[data-filter-count]')!;

  function sync() {
    const selectedLink = links.find(link => link.dataset.series === series.value);
    for (const link of links) {
      if (link === selectedLink) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    field.placeholder = series.value ? 'Search ' + (selectedLink?.dataset.label ?? series.value) + '…' : defaultHint;
    field.setAttribute('aria-label', series.value ? 'Search within ' + series.value : 'Search all blog notes');
    const lang = archive.querySelector<HTMLElement>('[data-lang-filter][aria-pressed=true]')?.dataset.langFilter ?? 'all';
    let visible = 0;
    for (const group of groups) {
      const selected = !series.value || group.dataset.postGroup === series.value;
      let size = 0;
      for (const row of group.querySelectorAll<HTMLAnchorElement>('.post-row')) {
        row.hidden = lang !== 'all' && row.lang !== lang;
        if (!row.hidden) size++;
      }
      group.hidden = !selected || !size;
      if (selected) visible += size;
    }
    count.textContent = visible + (visible === 1 ? ' post' : ' posts');
  }

  function hash() {
    return series.value ? links.find(a => a.dataset.series === series.value)?.hash ?? '' : '';
  }

  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      series.value = link.dataset.series!;
      const next = hash();
      if (location.hash !== next) {
        history.pushState(history.state, '', location.pathname + location.search + next);
      }
      // Keep the switcher in place if it has already reached the header.
      const pinned = archive.getBoundingClientRect().top < link.getBoundingClientRect().top;
      sync();
      if (pinned) archive.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  for (const button of languages) {
    button.addEventListener('click', () => {
      for (const other of languages) other.setAttribute('aria-pressed', String(other === button));
      sync();
    });
  }

  function restore(name: string | null) {
    series.value = name ?? links.find(a => a.hash === location.hash)?.dataset.series ?? '';
    sync();
  }
  return { hash, restore, sync };
}
