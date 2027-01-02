import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';
import type { CatalogLayout } from '../../data/sectionSettings';

const easing = 'cubic-bezier(.25,.8,.25,1)';
const items = (page: HTMLElement) => Array.from(page.querySelectorAll<HTMLElement>('.lib-card[data-item]'));
const cover = (item: HTMLElement) => item.querySelector<HTMLImageElement>('.lib-card__cover, .test-tile__image');

function picture(img: HTMLImageElement, bounds: DOMRect) {
  const box = img.getBoundingClientRect();
  return {
    transform: `translate(${box.left - bounds.left}px, ${box.top - bounds.top}px)`,
    width: box.width + 'px',
    height: box.height + 'px',
    objectPosition: getComputedStyle(img).objectPosition,
  };
}

function snapshot(page: HTMLElement, animate: boolean) {
  const bounds = page.getBoundingClientRect();
  const top = bounds.top + (parseFloat(getComputedStyle(page).scrollPaddingTop) || 0);
  const visible = items(page).filter(item => {
    const rect = item.getBoundingClientRect();
    return rect.bottom > top && rect.top < bounds.bottom;
  });
  const photos = new Map<string, ReturnType<typeof picture>>();
  if (animate && !page.closest('[inert]')) {
    for (const item of visible) {
      const img = cover(item);
      if (img && img.getBoundingClientRect().bottom > top) photos.set(item.dataset.item!, picture(img, bounds));
    }
  }
  return { page, photos, first: visible[0], scroll: page.scrollTop };
}

// Обложка переходит из прямоугольника в квадрат. object-fit сохраняет пропорции иллюстрации.
// Копии живут только на время перехода и не участвуют ни в прокрутке, ни в выборе.
function animateLayout(page: HTMLElement, photos: ReturnType<typeof snapshot>['photos']) {
  const bounds = page.getBoundingClientRect();
  const visible = items(page).filter(item => {
    const rect = item.getBoundingClientRect();
    return rect.bottom > bounds.top && rect.top < bounds.bottom;
  });
  const overlay = document.createElement('div');
  overlay.className = 'catalog-transition';
  overlay.inert = true;
  const animations: Animation[] = [];
  visible.forEach((item, index) => {
    const from = photos.get(item.dataset.item!);
    const img = cover(item);
    const delay = Math.min(index, 6) * 10;
    if (from && img) {
      const copy = img.cloneNode() as HTMLImageElement;
      copy.className = '';
      copy.loading = 'eager';
      overlay.append(copy);
      const to = picture(img, bounds);
      // Сначала сужаем обложки, затем собираем их в ряд. В обратную сторону раскрываем ближе к концу.
      const narrow = parseFloat(to.width) < parseFloat(from.width) ? to : from;
      animations.push(copy.animate([from, { width: narrow.width, offset: .65 }, to],
        { duration: 300, easing, fill: 'both' }));
      animations.push(copy.animate({ opacity: [1, 0] }, { delay: 195, duration: 105, fill: 'both' }));
    }
    animations.push(item.animate(
      [{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }],
      { delay: from ? 130 : delay, duration: 200, easing, fill: 'backwards' },
    ));
  });
  page.parentElement?.append(overlay);
  const start = page.scrollTop;
  const stop = () => {
    page.removeEventListener('scroll', onScroll);
    page.removeEventListener('pointerdown', stop);
    window.removeEventListener('resize', stop);
    overlay.remove();
    animations.forEach(animation => animation.cancel());
  };
  const onScroll = () => { if (page.scrollTop !== start) stop(); };
  // После поворота экрана или нового касания прежние координаты уже не подходят.
  page.addEventListener('scroll', onScroll, { passive: true });
  page.addEventListener('pointerdown', stop);
  window.addEventListener('resize', stop);
  void Promise.allSettled(animations.map(animation => animation.finished)).then(stop);
  return stop;
}

export function useCatalogLayout(root: RefObject<HTMLElement>, preferred: CatalogLayout) {
  const [layout, setLayout] = useState(preferred);
  const pending = useRef<ReturnType<typeof snapshot>[]>([]);
  // Своя позиция в каждом разделе. Если сетку не прокручивали, возвращаемся ровно к исходной строке.
  const positions = useRef(new WeakMap<HTMLElement, Partial<Record<CatalogLayout, number>>>());
  const previous = useRef(layout);
  useLayoutEffect(() => {
    if (preferred === layout) return;
    if (root.current) {
      const animate = isWhiteBackground() && !reducedMotion() && !root.current.closest('[inert]');
      pending.current = Array.from(root.current.querySelectorAll<HTMLElement>('.library-page__page'),
        page => snapshot(page, animate));
    }
    setLayout(preferred);
  }, [root, preferred, layout]);
  useLayoutEffect(() => {
    let stop: (() => void) | undefined;
    for (const { page, first, photos, scroll } of pending.current) {
      if (!first || !page.contains(first)) continue;
      const saved = positions.current.get(page);
      const positionsAtScroll = saved?.[previous.current] === scroll ? saved : {};
      const restored = positionsAtScroll[layout];
      if (restored !== undefined) {
        page.scrollTop = restored;
      } else if (!scroll) {
        page.scrollTop = 0;
      } else {
        const inset = parseFloat(getComputedStyle(page).scrollPaddingTop) || 0;
        const offset = first.getBoundingClientRect().top - page.getBoundingClientRect().top;
        page.scrollTop += offset - inset;
      }
      positions.current.set(page, { ...positionsAtScroll, [previous.current]: scroll, [layout]: page.scrollTop });
      if (photos.size && !page.closest('[inert]') && !reducedMotion()) stop = animateLayout(page, photos);
    }
    previous.current = layout;
    pending.current = [];
    return stop;
  }, [layout]);
  return layout;
}
