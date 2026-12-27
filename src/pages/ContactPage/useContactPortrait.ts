import { useLayoutEffect } from 'react';

/** Меняем только слой портрета. Высота ленты и позиция под пальцем остаются прежними. */
export function useContactPortrait(screen: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!screen) return;
    const scroll = screen.querySelector<HTMLElement>('.ct__scroll')!;
    const summary = scroll.querySelector<HTMLElement>('.ct__summary')!;
    const travel = summary.querySelector<HTMLElement>('.ct__portrait')!;
    const controls = screen.querySelector<HTMLElement>('.ct__controls')!;
    const identity = summary.querySelector<HTMLElement>('.ct__id')!;
    let distance = 0;
    let titleStart = 0;
    let titleRange = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const progress = (value: number) => Math.max(0, Math.min(1, value));

    function update() {
      const y = scroll.scrollTop;
      const portrait = progress(y / distance);
      const title = progress((y - titleStart) / titleRange);
      summary.style.setProperty('--portrait-progress', String(motion.matches ? Math.round(portrait) : portrait));
      identity.style.setProperty('--title-progress', String(motion.matches ? Math.floor(title) : title));
      // В каждый момент видно только одно имя, даже если прокрутка остановилась посередине.
      identity.toggleAttribute('data-cover', portrait < 0.5);
      controls.toggleAttribute('data-compact', title === 1);
      identity.toggleAttribute('data-compact', title === 1);
    }

    function measure() {
      distance = Math.max(1, travel.offsetHeight);
      // Даже у контакта без заполненных полей можно свернуть обложку до круга.
      scroll.style.setProperty('--compact-height', (summary.offsetHeight - distance) + 'px');
      titleRange = Math.max(1, controls.offsetHeight - parseFloat(getComputedStyle(controls).paddingTop));
      titleStart = identity.offsetTop - controls.offsetHeight;
      update();
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(summary);
    observer.observe(controls);
    scroll.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      scroll.removeEventListener('scroll', update);
    };
  }, [screen]);
}
