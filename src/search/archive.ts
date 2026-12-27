// The open category also scopes search.
export function initArchive(archive: HTMLElement, series: HTMLSelectElement, field: HTMLInputElement) {
  const defaultHint = field.placeholder;
  const groups = [...archive.querySelectorAll<HTMLDetailsElement>('[data-post-group]')];
  const jumps = archive.querySelectorAll<HTMLAnchorElement>('[data-jump]');
  const languages = archive.querySelectorAll<HTMLButtonElement>('[data-lang-filter]');

  function selected() {
    return groups.find(group => group.dataset.postGroup === series.value);
  }

  function hash() {
    const current = selected();
    return current ? '#' + current.id : '';
  }

  function sync() {
    const current = selected();
    for (const group of groups) group.open = group === current;
    for (const link of jumps) {
      if (link.dataset.jump === series.value) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    field.placeholder = current ? 'Search ' + series.value + '…' : defaultHint;
    field.setAttribute('aria-label', current ? 'Search within ' + series.value : 'Search all blog posts');
  }

  function choose(group?: HTMLDetailsElement) {
    series.value = group?.dataset.postGroup ?? '';
    const next = hash();
    if (location.hash !== next) {
      history.pushState(history.state, '', location.pathname + location.search + next);
    }
    sync();
    if (group) group.scrollIntoView({ block: 'start', behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }

  for (const group of groups) {
    group.querySelector('summary')!.addEventListener('click', event => {
      event.preventDefault();
      choose(group.open ? undefined : group);
    });
  }

  for (const link of jumps) {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      choose(groups.find(group => group.dataset.postGroup === link.dataset.jump));
    });
  }

  for (const button of languages) {
    button.addEventListener('click', () => {
      for (const other of languages) other.setAttribute('aria-pressed', String(other === button));
      const lang = button.dataset.langFilter;
      for (const group of groups) {
        for (const row of group.querySelectorAll<HTMLAnchorElement>('.post-row')) {
          row.hidden = lang !== 'all' && row.lang !== lang;
        }
        group.hidden = !group.querySelector('.post-row:not([hidden])');
      }
      if (selected()?.hidden) choose();
    });
  }

  function restore(name: string | null) {
    // Old bookmarks and saved searches for AI-related still reach the paper notes.
    const id = location.hash === '#ai-related' ? 'paper-notes' : location.hash.slice(1);
    series.value = name === 'AI-related' ? '论文笔记'
      : name ?? groups.find(group => group.id === id)?.dataset.postGroup ?? '';
    sync();
  }
  return { hash, restore, sync };
}
