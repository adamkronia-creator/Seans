import { useLayoutEffect, useRef, type RefObject, type TouchEvent, type UIEvent } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion, runSpring, swipeCommits, SWIPE_SLOP, VelocityTracker } from '../../utils/swipe';

const MIN_DX = 60;
const DOMINANCE = 1.8;
const EDGE = 28;
const ease = 'cubic-bezier(.2,.8,.25,1)';

export function feedback(pattern: number | number[] = 8) {
  if (!reducedMotion() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}

interface Drag { offset: number; velocity: number }

function slidePages(host: HTMLElement, outgoing: HTMLElement | undefined, oldTop: number, dir: number, drag?: Drag) {
  // Как в SwipePager: соседние страницы движутся вместе, шапка и фон неподвижны.
  // React уже снял предыдущий шаг. На время движения он только виден.
  const old = outgoing && outgoing !== host && !outgoing.isConnected ? outgoing : undefined;
  if (old) {
    old.inert = true;
    old.setAttribute('aria-hidden', 'true');
    old.setAttribute('data-pass-leaving', '');
    old.querySelectorAll('[id], [name]').forEach(node => {
      node.removeAttribute('id');
      node.removeAttribute('name');
    });
    Object.assign(old.style, {
      position: 'absolute', top: host.offsetTop + 'px', left: host.offsetLeft + 'px',
      width: host.offsetWidth + 'px', height: host.offsetHeight + 'px', pointerEvents: 'none',
    });
    host.before(old);
    old.scrollTop = oldTop;
  }
  const from = dir + (drag?.offset ?? 0);
  const paint = (x: number) => {
    host.style.translate = 100 * x + '% 0';
    if (old) old.style.translate = 100 * (x - dir) + '% 0';
  };
  const clear = () => {
    old?.remove();
    host.style.removeProperty('translate');
  };
  paint(from);
  const stop = runSpring({ from, to: 0, velocity: drag?.velocity ?? 0, onFrame: paint, onDone: clear });
  return () => { stop(); clear(); };
}

// Двигаем всю область чтения. Шапка, масштабирование и кнопки остаются неподвижными.
export function usePassSwipe(ref: RefObject<HTMLDivElement>, step: number, enabled: boolean,
  onSwipe: (delta: number) => void) {
  const prior = useRef(step);
  const previousPage = useRef<HTMLDivElement>();
  const scrollTop = useRef(0);
  const touch = useRef<{ x: number; y: number; dx: number; speed: VelocityTracker }>();
  const release = useRef<Drag>();
  const finish = useRef<() => void>();
  const spring = useRef<Animation>();

  useLayoutEffect(() => {
    const host = ref.current;
    const previous = prior.current;
    const outgoing = previousPage.current;
    const oldTop = scrollTop.current;
    if (host) previousPage.current = host;
    prior.current = step;
    touch.current = undefined;
    spring.current?.cancel();
    if (!host) return;
    host.style.removeProperty('translate');
    if (previous === step) return;
    scrollTop.current = 0;
    host.scrollTop = 0;
    host.scrollLeft = 0;
    if (reducedMotion() || !enabled) return;
    feedback(5);
    const white = isWhiteBackground();
    // Экран завершения имеет служебный индекс −2, но открывается движением вперёд.
    const forward = white && (step === -2 || previous === -2) ? step === -2 : step > previous;
    const dir = forward ? 1 : -1;
    if (white) {
      const drag = release.current;
      release.current = undefined;
      const stop = slidePages(host, outgoing, oldTop, dir, drag);
      finish.current = stop;
      return () => { stop(); finish.current = undefined; };
    }
    const distance = dir * 12 + '%';
    const enter = host.animate([{ opacity: 0, transform: 'translateX(' + distance + ')' },
      { opacity: 1, transform: 'none' }], { duration: 260, easing: ease });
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
    onScroll(e: UIEvent<HTMLDivElement>) { scrollTop.current = e.currentTarget.scrollTop; },
    onTouchStart(e: TouchEvent) {
      finish.current?.();
      finish.current = undefined;
      release.current = undefined;
      const t = e.touches[0];
      const blocked = (e.target as Element).closest(
        'textarea,select,input:not([type=radio]),[contenteditable]:not([contenteditable=false]),[data-no-swipe],[data-hscroll],.tf-slider',
      );
      if (!enabled || e.touches.length !== 1 || t.clientX < EDGE ||
        (blocked && e.currentTarget.contains(blocked))) return restore();
      const speed = new VelocityTracker();
      speed.push(e.timeStamp, t.clientX);
      touch.current = { x: t.clientX, y: t.clientY, dx: 0, speed };
    },
    onTouchMove(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      if (e.touches.length !== 1) return restore();
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (Math.abs(dy) > 8 && Math.abs(dx) < Math.abs(dy) * DOMINANCE) return restore();
      if (Math.abs(dx) < 6 && !start.dx) return;
      start.speed.push(e.timeStamp, e.touches[0].clientX);
      start.dx = dx;
      spring.current?.cancel();
      if (ref.current && !reducedMotion()) {
        const shift = isWhiteBackground() ? Math.max(-ref.current.clientWidth, Math.min(dx, ref.current.clientWidth)) : 104 * Math.tanh(dx / 155);
        ref.current.style.translate = shift + 'px 0';
      }
    },
    onTouchCancel: restore,
    onTouchEnd(e: TouchEvent) {
      const start = touch.current;
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const width = ref.current?.clientWidth || window.innerWidth;
      const velocity = start.speed.velocity(e.timeStamp);
      const commit = isWhiteBackground()
        ? Math.abs(dx) > SWIPE_SLOP && swipeCommits(Math.abs(dx), Math.sign(dx) * velocity, width)
        : Math.abs(dx) >= MIN_DX;
      if (enabled && commit && Math.abs(dx) >= Math.abs(dy) * DOMINANCE) {
        const offset = Math.min(1, Math.max(-1, start.dx / width));
        const speed = Math.min((1 - Math.abs(offset)) * 20, Math.abs(velocity) * 1000 / width);
        release.current = { offset, velocity: Math.sign(dx) * speed };
        onSwipe(dx < 0 ? 1 : -1);
        // Переход может быть запрещён, например пока нет обязательного ответа.
        requestAnimationFrame(() => { release.current = undefined; });
      }
      restore();
    },
  };
}
