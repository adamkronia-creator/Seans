import { useEffect, useRef } from 'react';
import { guardBack } from '../../router';

const opened: symbol[] = [];
let previousOverflow = '';

/**
 * Общее для нижних окон: Escape закрывает, пока окно открыто, страница под ним не прокручивается.
 * Системная «назад» закрывает окно и оставляет человека на том же экране.
 */
export function useSheet(onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const id = Symbol();
    if (opened.length === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    opened.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || opened[opened.length - 1] !== id) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('keydown', onKey);
    const release = guardBack(() => close.current());
    return () => {
      document.removeEventListener('keydown', onKey);
      opened.splice(opened.indexOf(id), 1);
      if (opened.length === 0) document.body.style.overflow = previousOverflow;
      release();
    };
  }, []);
}
