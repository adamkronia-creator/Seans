import { useLayoutEffect } from 'react';

/** Размер портрета меняет CSS-анимация. Прокрутка только выбирает состояние. */
export function useContactPortrait(screen: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!screen) return;
    const scroll = screen.querySelector<HTMLElement>('.ct__scroll')!;
    const summary = scroll.querySelector<HTMLElement>('.ct__summary')!;
    const portrait = summary.querySelector<HTMLElement>('.ct__portrait')!;
    const controls = screen.querySelector<HTMLElement>('.ct__controls')!;
    const identity = summary.querySelector<HTMLElement>('.ct__id')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let bar = 0;
    let titleStart = 0;
    let folded = false;

    function update() {
      const y = scroll.scrollTop;
      // Разные пороги защищают от повторного запуска при небольшом движении назад.
      folded = folded ? y > bar / 3 : y >= bar;
      summary.toggleAttribute('data-folded', folded);

      const title = Math.max(0, Math.min(1, (y - titleStart) / bar));
      identity.style.setProperty('--title-progress', String(motion.matches ? Math.floor(title) : title));
      controls.toggleAttribute('data-compact', title === 1);
      identity.toggleAttribute('data-compact', title === 1);
    }

    function measure() {
      bar = Math.max(1, controls.offsetHeight - parseFloat(getComputedStyle(controls).paddingTop));
      titleStart = identity.offsetTop - controls.offsetHeight;
      // Даже у пустой карточки остаётся ход прокрутки для сворачивания фото.
      scroll.style.setProperty('--details-height', (summary.offsetHeight - portrait.offsetHeight) + 'px');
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
