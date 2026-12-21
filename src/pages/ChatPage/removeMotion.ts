import { reducedMotion } from '../../utils/swipe';

// Снимаем координаты один раз до удаления. После обновления списка двигаются
// только видимые строки, у которых действительно изменилась позиция.
export function prepareRemoval(feed: HTMLElement | null, ids: string[]) {
  const parent = feed?.parentElement;
  if (!parent || !feed || reducedMotion()) return;
  const bounds = parent.getBoundingClientRect();
  const remaining = new Map<HTMLElement, number>();
  for (const row of feed.querySelectorAll<HTMLElement>('[data-mid]')) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom < bounds.top || rect.top > bounds.bottom) continue;
    if (!ids.includes(row.dataset.mid!)) {
      remaining.set(row, rect.top);
      continue;
    }
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.inert = true;
    ghost.removeAttribute('data-mid');
    ghost.removeAttribute('data-selecting');
    ghost.removeAttribute('data-selected');
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, {
      position: 'absolute', pointerEvents: 'none', margin: 0,
      left: rect.left - bounds.left + 'px', top: rect.top - bounds.top + 'px',
      width: rect.width + 'px', height: rect.height + 'px', maxWidth: 'none',
    });
    parent.append(ghost);
    const fade = ghost.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .92 }],
      { duration: 160, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = fade.oncancel = () => ghost.remove();
  }
  return () => {
    for (const [row, y] of remaining) {
      if (!row.isConnected) continue;
      const shift = y - row.getBoundingClientRect().top;
      if (Math.abs(shift) < 1) continue;
      row.animate([{ translate: '0 ' + shift + 'px' }, { translate: '0 0' }],
        { duration: 240, easing: 'cubic-bezier(.22,.7,.25,1)', delay: 50, fill: 'backwards' });
    }
  };
}
