import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useExitAnimation } from '../../utils/exitAnimation';
import { useSheetDrag } from './useSheetDrag';
import './EditSheet.css';

/**
 * Затемнение на весь экран с окном внутри (.sheet): окно выезжает снизу, при закрытии уезжает обратно.
 * Окно закрывается нажатием на затемнение и свайпом вниз (useSheetDrag).
 */
export function SheetOverlay({ onClose, children, keyboardOverlay = false }: { onClose: () => void; children: ReactNode; keyboardOverlay?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useExitAnimation(ref);
  // Индикатор закрытия размещаем внутри окна (.sheet).
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setSheet(ref.current?.querySelector<HTMLElement>('.sheet') ?? null), []);
  useSheetDrag(ref, onClose);
  // Экранная клавиатура: окно и панель форматирования поднимаются над ней и остаются на виду
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    /** Поле, которое сейчас набирают, остаётся на виду: клавиатура и сдвиг окна не должны уводить его за край прокрутки */
    const reveal = () => {
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !field.matches('input, textarea, [contenteditable]') || !el.contains(field)) return;
      const body = field.closest<HTMLElement>('.sheet__body');
      if (!body) return;
      // Поле заголовка стоит в карточке-шапке: показываем её целиком
      const box = field.closest<HTMLElement>('.sheet__preview') ?? field;
      const margin = 16;
      const scroller = body.getBoundingClientRect();
      const selection = window.getSelection();
      const range = field.isContentEditable && selection?.rangeCount && field.contains(selection.focusNode)
        ? selection.getRangeAt(0).cloneRange()
        : null;
      range?.collapse(selection?.focusNode === range.startContainer && selection.focusOffset === range.startOffset);
      const caret = range?.getBoundingClientRect();
      const rect = caret?.height ? caret : box.getBoundingClientRect();
      const bottomMargin = field.isContentEditable ? 0 : field.matches('textarea') ? 65 : margin;
      const bottomLimit = scroller.bottom - bottomMargin;
      if (rect.top < scroller.top + margin) body.scrollTop += rect.top - scroller.top - margin;
      else if (rect.bottom > bottomLimit) body.scrollTop += rect.bottom - bottomLimit;
    };
    const fit = () => {
      if (el.classList.contains('is-leaving')) return;
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      // В поиске по заданиям меняется только запас прокрутки под последней строкой.
      if (keyboardOverlay) {
        el.style.setProperty('--keyboard-cover', covered > 80 ? `${covered}px` : '');
        return;
      }
      el.toggleAttribute('data-keyboard', covered > 80);
      el.style.bottom = covered > 80 ? `${covered}px` : '';
      // Окно парит в --sheet-inset от краёв (сверху тоже): высота видимой части минус отступы сверху и снизу
      el.style.setProperty('--sheet-max', covered > 80 ? `calc(${vv.height}px - var(--sheet-inset, 4px) * 2 - var(--safe-bottom, 0px))` : '');
      reveal();
    };
    // Клавиатура выезжает не сразу: сначала фокус, потом изменение окна; проверяем и там, и там
    const onFocus = () => {
      reveal();
      window.setTimeout(reveal, 120);
      window.setTimeout(reveal, 350);
    };
    el.addEventListener('focusin', onFocus);
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      el.removeEventListener('focusin', onFocus);
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, [keyboardOverlay]);
  // Окно живёт в body, вне экрана; если открыто с экрана на новой системе, оно оформлено по ней же (data-pm)
  const pm = document.querySelector('.screen[data-layer="top"][data-pm]') !== null;
  return createPortal(
    <div ref={ref} className="sheet-overlay" data-pm={pm ? '' : undefined} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {children}
      {sheet &&
        createPortal(
          <button type="button" className="sheet__close" aria-label="Закрыть" onMouseDown={(e) => e.stopPropagation()} onClick={onClose} />,
          sheet,
        )}
    </div>,
    document.body,
  );
}
