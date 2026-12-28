import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { useExitAnimation } from '../../utils/exitAnimation';
import { useSheet } from './useSheet';
import { useSheetDrag } from './useSheetDrag';
import './EditSheet.css';

export interface SheetProps {
  title: string;
  onClose: () => void;
  className?: string;
  descriptionId?: string;
  /** Действия вне перетаскиваемой части, например навигация библиотеки. */
  dock?: { id: string; node: ReactNode };
  children: ReactNode;
}

interface OverlayProps extends SheetProps {
  panelRef?: Ref<HTMLDivElement>;
  onBack?: () => void;
  keyboardOverlay?: boolean;
  withTabs?: boolean;
  libraryFilters?: boolean;
}

/** Единственная оболочка нижнего окна. Для обычных форм и списков используйте Frame. */
export function SheetOverlay({
  title, onClose, onBack, className, descriptionId, dock, panelRef, children,
  keyboardOverlay = false, withTabs, libraryFilters,
}: OverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  useSheet(onClose, ref, onBack);
  useExitAnimation(ref);
  useSheetDrag(ref, onClose);
  // Экранная клавиатура: окно и панель форматирования поднимаются над ней и остаются на виду
  useLayoutEffect(() => {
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
      // При сдвиге видимой области часть верхней безопасной зоны уже за экраном.
      el.style.setProperty('--sheet-max', covered > 80 ? `calc(${vv.height}px - max(0px, var(--safe-top, 0px) - ${vv.offsetTop}px) - var(--safe-bottom, 0px))` : '');
      reveal();
    };
    let early: number;
    let late: number;
    const clearTimers = () => {
      window.clearTimeout(early);
      window.clearTimeout(late);
    };
    // Клавиатура выезжает не сразу: сначала фокус, потом изменение окна; проверяем и там, и там
    const onFocus = () => {
      clearTimers();
      reveal();
      early = window.setTimeout(reveal, 120);
      late = window.setTimeout(reveal, 350);
    };
    el.addEventListener('focusin', onFocus);
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      clearTimers();
      el.removeEventListener('focusin', onFocus);
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, [keyboardOverlay]);
  // Окно живёт в body, вне экрана; если открыто с экрана на новой системе, оно оформлено по ней же (data-pm)
  const pm = document.documentElement.dataset.bg === 'white' || document.querySelector('.screen[data-layer="top"][data-pm]') !== null;
  return createPortal(
    <div ref={ref} className="sheet-overlay" data-pm={pm ? '' : undefined} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className={className ? `sheet ${className}` : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-describedby={descriptionId}
        aria-owns={dock?.id}
        tabIndex={-1}
        data-with-tabs={withTabs ? '' : undefined}
        data-library-filters={libraryFilters ? '' : undefined}
      >
        {children}
        <button type="button" className="sheet__close" aria-label="Закрыть окно" onClick={onClose} />
      </div>
      {dock?.node}
    </div>,
    document.body,
  );
}
