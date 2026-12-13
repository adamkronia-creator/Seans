import { reducedMotion } from '../../utils/swipe';

// Снимаем размеры только у изменяемого сообщения. После обновления React
// анимируем сам пузырь, чтобы соседние строки двигались вместе с ним.
export function prepareReaction(feed: HTMLElement | null, id: string, follow: boolean) {
  if (!feed || reducedMotion()) return;
  const row = feed.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`);
  const bubble = row?.matches('.bubble') ? row : row?.querySelector<HTMLElement>('.bubble');
  if (!bubble) return;
  const before = bubble.getBoundingClientRect();
  const beforeChips = new Set(bubble.querySelectorAll('.bubble__reaction'));
  const old = bubble.querySelector<HTMLElement>('.bubble__reaction--mine:not([inert])');
  const rect = old?.getBoundingClientRect();
  const copy = old?.cloneNode(true) as HTMLElement | undefined;

  return () => {
    if (!bubble.isConnected) return;
    const after = bubble.getBoundingClientRect();
    const next = bubble.querySelector<HTMLElement>('.bubble__reaction--mine:not([inert])');
    const easing = 'cubic-bezier(.22,.8,.28,1)';
    if (copy && rect && !old?.isConnected) {
      // Копия вне потока даёт доиграть исчезновение уже снятой реакции.
      copy.inert = true;
      copy.setAttribute('aria-hidden', 'true');
      Object.assign(copy.style, {
        position: 'absolute', pointerEvents: 'none', left: `${rect.left - before.left}px`,
        top: `${rect.top - before.top}px`,
      });
      bubble.append(copy);
      const exit = copy.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .35 }], { duration: 150, easing: 'ease-in' });
      exit.onfinish = exit.oncancel = () => copy.remove();
    }
    const chip = next ?? (old?.isConnected ? old : null);
    if (chip && (!chip.matches('.bubble__reaction--count') || !beforeChips.has(chip))) {
      chip.animate(next
        ? [{ opacity: 0, scale: .55 }, { opacity: 1, scale: 1.12 }, { scale: 1 }]
        : [{ scale: 1 }, { scale: .8 }, { scale: 1 }],
        { duration: 260, easing: 'ease-out' });
    }
    if (before.height === after.height && before.width === after.width) return;
    const size = (r: DOMRect) => ({ width: `${r.width}px`, height: `${r.height}px`, overflow: 'clip' });
    const resize = bubble.animate([size(before), size(after)], {
      duration: 230, easing, delay: after.height < before.height ? 90 : 0, fill: 'backwards',
    });
    if (!follow) return;
    // У нижнего края держим последнюю строку над полем ввода.
    const followEnd = () => {
      if (feed.scrollHeight - feed.clientHeight - feed.scrollTop > 80) observer.disconnect();
      else feed.scrollTop = feed.scrollHeight;
    };
    const observer = new ResizeObserver(followEnd);
    observer.observe(bubble);
    resize.oncancel = () => observer.disconnect();
    resize.onfinish = () => {
      followEnd();
      observer.disconnect();
    };
  };
}
