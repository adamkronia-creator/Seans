import { useEffect, useRef, type RefObject } from 'react';
import { guardBack } from '../../router';

const opened: { root?: HTMLElement | null }[] = [];
let previousOverflow = '';

/** Навигация включает закреплённые кнопки, которые рисуются рядом с листом. */
function cycleFocus(event: KeyboardEvent, overlay: HTMLElement) {
  const targets = Array.from(overlay.querySelectorAll<HTMLElement>(
    'button, a[href], input, textarea, select, audio[controls], video[controls], [tabindex], [contenteditable="true"]',
  )).filter(el => (el.tabIndex >= 0 || el.isContentEditable) && !el.matches(':disabled')
    && !el.closest('[inert], [aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  const current = targets.findIndex(el => el === document.activeElement);
  const end = event.shiftKey ? 0 : targets.length - 1;
  if (current !== -1 && current !== end) return;
  event.preventDefault();
  targets[event.shiftKey ? targets.length - 1 : 0]?.focus();
}

/** Только верхнее окно обрабатывает клавиатуру. У вложенного экрана есть свой шаг «Назад». */
export function useSheet(onClose: () => void, overlay?: RefObject<HTMLElement>, onBack?: () => void) {
  const close = useRef(onClose);
  const back = useRef(onBack);
  const opener = useRef(document.activeElement);
  close.current = onClose;
  back.current = onBack;
  useEffect(() => {
    const root = overlay?.current;
    const layer = { root };
    if (opened.length === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    // Вложенный лист (например, вопросы поверх предпросмотра) временно закрывает предыдущий для навигации.
    const parent = opened[opened.length - 1]?.root;
    if (root && parent) parent.inert = true;
    opened.push(layer);
    const trigger = opener.current;
    if (root && !root.contains(document.activeElement)) {
      root.querySelector<HTMLElement>('.sheet')?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || opened[opened.length - 1] !== layer) return;
      if (e.key === 'Tab' && root) cycleFocus(e, root);
      if (e.key !== 'Escape') return;
      e.preventDefault();
      (back.current ?? close.current)();
    };
    document.addEventListener('keydown', onKey);
    const release = guardBack(() => close.current());
    return () => {
      document.removeEventListener('keydown', onKey);
      const wasTop = opened[opened.length - 1] === layer;
      opened.splice(opened.indexOf(layer), 1);
      const next = opened[opened.length - 1]?.root;
      if (root && wasTop && next && !next.classList.contains('is-leaving')) next.inert = false;
      if (opened.length === 0) document.body.style.overflow = previousOverflow;
      release();
      // При переходе между листами или на другой экран не отбираем фокус у нового поля.
      if (wasTop && root && !root.isConnected && trigger instanceof HTMLElement && trigger.isConnected && !trigger.closest('[inert], [aria-hidden="true"]')
        && (document.activeElement === document.body || root.contains(document.activeElement))) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [overlay]);

  const nested = !!onBack;
  useEffect(() => nested ? guardBack(() => back.current?.()) : undefined, [nested]);
}
