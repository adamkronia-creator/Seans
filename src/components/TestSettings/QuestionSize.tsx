import { reducedMotion } from '../../utils/swipe';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

const sizeKey = 'seans-question-size';
const sizes = [14, 16, 18, 20, 22, 24, 26, 28];
const listeners = new Set<() => void>();
let questionSize = 16;
try {
  const saved = Number(localStorage.getItem(sizeKey));
  if (sizes.includes(saved)) questionSize = saved;
} catch { /* Хранилище недоступно. */ }

function subscribeSize(refresh: () => void) {
  listeners.add(refresh);
  return () => { listeners.delete(refresh); };
}

export function QuestionSize() {
  const size = useSyncExternalStore(subscribeSize, () => questionSize);
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const page = ref.current?.closest<HTMLElement>('.test-document');
    if (!page) return;
    const scroll = page.querySelector<HTMLElement>('.test-settings__scroll');
    const edge = scroll?.getBoundingClientRect().top ?? 0;
    const anchor = Array.from(scroll?.querySelectorAll('.tf-entry-panel__head, .tf-q, .tf-hint, textarea, .blank-answer, .blank-rules p') ?? [])
      .find(el => el.getBoundingClientRect().top >= edge && el.getBoundingClientRect().top < edge + (scroll?.clientHeight ?? 0));
    const from = parseFloat(page.style.getPropertyValue('--reading-size')) || size;
    const start = performance.now();
    const areas = page.querySelectorAll('textarea');
    let frame = 0;
    const tick = (now: number) => {
      const t = from === size || reducedMotion() ? 1 : Math.min(1, Math.max(0, now - start) / 200);
      const current = size + (from - size) * (1 - t) ** 3;
      const before = anchor?.getBoundingClientRect().top;
      page.style.setProperty('--reading-size', current + 'px');
      page.style.setProperty('--reading-factor', String(current / 16));
      areas.forEach(el => el.dispatchEvent(new Event('reading-resize')));
      if (scroll && anchor?.isConnected && before !== undefined)
        scroll.scrollTop += anchor.getBoundingClientRect().top - before;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [size]);
  useLayoutEffect(() => {
    const page = ref.current?.closest<HTMLElement>('.test-document');
    if (!page) return;
    return () => {
      page.style.removeProperty('--reading-size');
      page.style.removeProperty('--reading-factor');
    };
  }, []);

  function resize(next: number) {
    if (!sizes.includes(next)) return;
    questionSize = next;
    try { localStorage.setItem(sizeKey, String(next)); } catch { /* До перезагрузки. */ }
    listeners.forEach(refresh => refresh());
  }

  return (
    <span ref={ref} className="question-size" role="group" aria-label="Размер текста">
      <button type="button" aria-label="Уменьшить текст" disabled={size === sizes[0]} onClick={() => resize(size - 2)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
      <button type="button" aria-label="Увеличить текст" disabled={size === sizes[sizes.length - 1]} onClick={() => resize(size + 2)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
    </span>
  );
}
