// Only keep a canvas awake while it is on screen and unobscured.
// Coalesce input, resize and animation into at most one paint per display frame.
export function canvasLoop(target: Element, paint: (now: number) => void, onVisibility: (active: boolean) => void) {
  const modal = document.querySelector<HTMLElement>('[data-cmd-modal]');
  let intersecting = false;
  let active = false;
  let frame = 0;
  let timer = 0;

  function cancel() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = 0;
  }

  function tick(now: number) {
    frame = 0;
    paint(now);
  }

  function queue(delay = 0) {
    if (!active || frame) return;
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (delay > 0) timer = window.setTimeout(queue, delay);
    else frame = requestAnimationFrame(tick);
  }

  function refresh() {
    const next = intersecting && !document.hidden && (!modal || modal.hidden);
    if (next === active) return;
    active = next;
    onVisibility(active);
    if (active) queue();
    else cancel();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    refresh();
  });
  const overlay = new MutationObserver(refresh);
  if (modal) overlay.observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  intersection.observe(target);
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('astro:before-swap', () => {
    active = false;
    cancel();
    intersection.disconnect();
    overlay.disconnect();
    document.removeEventListener('visibilitychange', refresh);
  }, { once: true });

  return queue;
}
