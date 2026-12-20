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
    page.style.setProperty('--reading-size', size + 'px');
    page.style.setProperty('--reading-factor', String(size / 16));
    return () => {
      page.style.removeProperty('--reading-size');
      page.style.removeProperty('--reading-factor');
    };
  }, [size]);

  function resize(next: number) {
    if (!sizes.includes(next)) return;
    const scroll = ref.current?.closest('.test-document')?.querySelector('.test-settings__scroll');
    const edge = scroll?.getBoundingClientRect().top ?? 0;
    const anchor = Array.from(scroll?.querySelectorAll('.tf-entry-panel, .tf-q, .blank-answer, .blank-rules p') ?? [])
      .find(el => el.getBoundingClientRect().top >= edge);
    const before = anchor?.getBoundingClientRect().top;
    questionSize = next;
    try { localStorage.setItem(sizeKey, String(next)); } catch { /* До перезагрузки. */ }
    listeners.forEach(refresh => refresh());
    requestAnimationFrame(() => {
      if (scroll && anchor?.isConnected && before !== undefined && before < edge + scroll.clientHeight)
        scroll.scrollTop += anchor.getBoundingClientRect().top - before;
    });
  }

  return (
    <span ref={ref} className="question-size" role="group" aria-label="Размер текста">
      <button type="button" aria-label="Уменьшить текст" disabled={size === sizes[0]} onClick={() => resize(size - 2)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
      <button type="button" aria-label="Увеличить текст" disabled={size === sizes[sizes.length - 1]} onClick={() => resize(size + 2)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
    </span>
  );
}
