import { createContext, useSyncExternalStore, type CSSProperties } from 'react';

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

export function useQuestionSize() {
  const size = useSyncExternalStore(subscribeSize, () => questionSize);
  function resize(button: HTMLButtonElement, next: number) {
    if (!sizes.includes(next)) return;
    const scroll = button.closest('.test-settings__scroll');
    const before = button.getBoundingClientRect().top;
    questionSize = next;
    try { localStorage.setItem(sizeKey, String(next)); } catch { /* До перезагрузки. */ }
    listeners.forEach(refresh => refresh());
    // При изменении высоты предыдущих вопросов удерживаем текущую строку на месте.
    requestAnimationFrame(() => {
      if (scroll && button.isConnected) scroll.scrollTop += button.getBoundingClientRect().top - before;
    });
  }
  const controls = (
    <span className="question-size" role="group" aria-label="Размер текста">
      <button type="button" aria-label="Уменьшить текст" disabled={size === sizes[0]} onClick={e => resize(e.currentTarget, size - 2)}>−</button>
      <button type="button" aria-label="Увеличить текст" disabled={size === sizes[sizes.length - 1]} onClick={e => resize(e.currentTarget, size + 2)}>+</button>
    </span>
  );
  return { controls, style: { '--question-size': `${size}px` } as CSSProperties };
}

export const TaskReadingContext = createContext<ReturnType<typeof useQuestionSize> | null>(null);
