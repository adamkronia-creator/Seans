import { useLayoutEffect, useRef } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';
import './DocumentMotion.css';

const ease = 'cubic-bezier(.22,.75,.22,1)';
const panels = '.tf-entry-panel, .blank-card';
const moving = new WeakMap<HTMLElement, { cancel: () => void; part?: string }>();

function reveal(node: Element, distance: number, delay = 0) {
  node.getAnimations().find(a => a.id === 'panel-enter')?.cancel();
  node.animate([
    { translate: `0 ${distance}px`, opacity: .63 },
    { translate: 'none', opacity: 1 },
  ], { id: 'panel-enter', duration: 230, easing: ease, delay, fill: 'backwards' });
}

/** Один наблюдатель на документ. Уже прочитанные карточки при возврате не двигаются. */
export function usePanelMotion<T extends HTMLElement>(
  enabled = true,
  { scroller = '.test-settings__scroll', items = panels } = {},
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const host = ref.current;
    const page = host?.closest<HTMLElement>(scroller);
    if (!host || !page || !enabled || !isWhiteBackground() || reducedMotion() || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        // Переход на экран и переход по ссылке уже анимированы.
        if (moving.has(page) || reducedMotion() || !entry.rootBounds ||
          entry.boundingClientRect.top < entry.rootBounds.bottom - 96) continue;
        reveal(entry.target, 8);
      }
    }, { root: page, rootMargin: '0px 0px -80px' });
    host.querySelectorAll(items).forEach(panel => observer.observe(panel));
    return () => {
      observer.disconnect();
      cancelPanelMove(page);
    };
  }, [enabled, scroller, items]);
  return ref;
}

export function cancelPanelMove(page: HTMLElement) {
  moving.get(page)?.cancel();
}

export function movingTo(page: HTMLElement) {
  return moving.get(page)?.part;
}

/** Короткий переход внутри текущей ленты. Через десятки вопросов не прокручиваем. */
export function moveToPanel(page: HTMLElement, target: HTMLElement, align: ScrollLogicalPosition = 'start', anchor?: HTMLElement) {
  cancelPanelMove(page);
  const startNode = anchor ?? target;
  startNode.closest(panels)?.getAnimations().find(a => a.id === 'panel-enter')?.cancel();
  const style = getComputedStyle(page);
  const inset = (parseFloat(style.scrollPaddingTop) || 0) + (anchor ? parseFloat(getComputedStyle(target).paddingTop) : 0);
  const bottom = parseFloat(style.scrollPaddingBottom) || parseFloat(style.paddingBottom) || 0;
  const from = page.scrollTop;
  const top = startNode.getBoundingClientRect().top - page.getBoundingClientRect().top + from;
  const room = Math.max(0, page.clientHeight - inset - bottom - target.offsetHeight);
  // Новая строка должна целиком поместиться над кнопками. Видимую строку не двигаем.
  const spare = align === 'nearest' ? room : align === 'center' ? room / 2 : 0;
  const to = Math.max(0, Math.min(top - inset - spare, page.scrollHeight - page.clientHeight));
  const delta = to - from;
  if (align === 'nearest' && delta <= 0) return;
  const far = Math.abs(delta) > page.clientHeight * 2;
  if (reducedMotion()) {
    page.scrollTop = to;
    return;
  }
  // Перейти к разделу можно, пока раскрываются параметры дневника или поле сообщения.
  // Их высота ещё меняется, поэтому следим за положением раздела до конца раскрытия.
  const section = target.hasAttribute('data-feed-part');
  const resizing = section && !anchor ? Array.from(page.querySelectorAll('.collapse')).flatMap(el => el.getAnimations()) : [];
  if (Math.abs(delta) < 2 && !resizing.length) {
    page.scrollTop = to;
    return;
  }
  const start = performance.now();
  const duration = align === 'nearest' ? 240 : Math.min(330, 175 + Math.abs(delta) * .16);
  let frame = 0;
  function cancel() {
    cancelAnimationFrame(frame);
    moving.delete(page);
    page.removeEventListener('pointerdown', cancel);
    page.removeEventListener('wheel', cancel);
    page.removeEventListener('keydown', cancel);
  }
  function tick(now: number) {
    const t = far ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
    const distance = resizing.length ? target.offsetTop - inset - from : delta;
    page.scrollTop = from + distance * (1 - (1 - t) ** 3);
    if (page.isConnected && (t < 1 || resizing.some(a => a.playState === 'running'))) {
      frame = requestAnimationFrame(tick);
    } else cancel();
  }
  moving.set(page, { cancel, part: target.closest<HTMLElement>('[data-feed-part]')?.dataset.feedPart });
  page.addEventListener('pointerdown', cancel);
  page.addEventListener('wheel', cancel, { passive: true });
  page.addEventListener('keydown', cancel);
  if (far) {
    page.scrollTop = to;
    const items = section && !anchor ? Array.from(target.children).slice(0, 3) : [startNode];
    items.forEach((item, index) => reveal(item, Math.sign(delta) * 16, index * 30));
  }
  frame = requestAnimationFrame(tick);
}
