import { useLayoutEffect, useRef, type RefObject, type TouchEvent } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';

const MIN_DX = 60;
const DOMINANCE = 1.8;
const EDGE = 28;
const ease = 'cubic-bezier(.2,.8,.25,1)';

export function feedback(pattern: number | number[] = 8) {
  if (!reducedMotion() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}

// Двигаем всю область чтения. Шапка, масштабирование и кнопки остаются неподвижными.
export function usePassSwipe(ref: RefObject<HTMLDivElement>, step: number, enabled: boolean,
  onSwipe: (delta: number) => void) {
  const prior = useRef(step);
  const touch = useRef<{ x: number; y: number; dx: number }>();
  const spring = useRef<Animation>();

  useLayoutEffect(() => {
    const host = ref.current;
    const previous = prior.current;
    prior.current = step;
    touch.current = undefined;
    spring.current?.cancel();
    if (!host) return;
    host.style.removeProperty('translate');
    if (previous === step) return;
    host.scrollTop = 0;
    host.scrollLeft = 0;
    if (reducedMotion() || !enabled) return;
    feedback(5);
    const white = isWhiteBackground();
    // Экран завершения имеет служебный индекс −2, но открывается движением вперёд.
    const forward = white && (step === -2 || previous === -2) ? step === -2 : step > previous;
    const dir = forward ? 1 : -1;
    const distance = white ? dir * 20 + 'px' : dir * 12 + '%';
    const enter = host.animate([{ opacity: white ? .5 : 0, transform: 'translateX(' + distance + ')' },
      { opacity: 1, transform: 'none' }], { duration: white ? 215 : 260, easing: ease });
    const paper = host.parentElement?.querySelector<HTMLElement>(':scope > .test-wallpaper');
    const drift = paper?.animate([{ translate: dir * 10 + 'px 0' }, { translate: '0 0' }], { duration: 360, easing: ease });
    return () => { enter.cancel(); drift?.cancel(); };
  }, [ref, step, enabled]);

  function restore() {
    touch.current = undefined;
    const host = ref.current;
    if (!host?.style.translate) return;
    const from = host.style.translate;
    host.style.removeProperty('translate');
    if (!reducedMotion()) spring.current = host.animate([{ translate: from }, { translate: '0 0' }],
      { duration: 220, easing: ease });
  }

  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      const blocked = (e.target as Element).closest(
        'textarea,select,input:not([type=radio]),[contenteditable]:not([contenteditable=false]),[data-no-swipe],[data-hscroll],.tf-slider',
      );
      if (!enabled || e.touches.length !== 1 || t.clientX < EDGE ||
        (blocked && e.currentTarget.contains(blocked))) return restore();
      touch.current = { x: t.clientX, y: t.clientY, dx: 0 };
    },
    onTouchMove(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      if (e.touches.length !== 1) return restore();
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (Math.abs(dy) > 8 && Math.abs(dx) < Math.abs(dy) * DOMINANCE) return restore();
      if (Math.abs(dx) < 6 && !start.dx) return;
      start.dx = dx;
      spring.current?.cancel();
      if (ref.current && !reducedMotion()) ref.current.style.translate = 104 * Math.tanh(dx / 155) + 'px 0';
    },
    onTouchCancel: restore,
    onTouchEnd(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (enabled && Math.abs(dx) >= MIN_DX && Math.abs(dx) >= Math.abs(dy) * DOMINANCE)
        onSwipe(dx < 0 ? 1 : -1);
      restore();
    },
  };
}
