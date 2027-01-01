import { useLayer } from './layer';
import type { PositionVia } from './followChips';
import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import '../styles/sticky-tabs.css';

/** Показываем фильтры при прокрутке и скрываем после остановки за началом списка. */
export function useTabVisibility() {
  const { top } = useLayer();
  const timer = useRef<number>();
  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback((tabs: HTMLElement | null, shouldFade?: () => boolean) => {
    window.clearTimeout(timer.current);
    if (!tabs) return;
    tabs.removeAttribute('data-faded');
    if (top && shouldFade) {
      timer.current = window.setTimeout(() => {
        if (shouldFade()) tabs.setAttribute('data-faded', '');
      }, 1000);
    }
  }, [top]);
}

/** Синхронизирует строку поиска и капсулу с прокруткой активного списка. */
export function useFloatingSearch(root: RefObject<HTMLElement>, sharedField = false) {
  const search = useRef<HTMLDivElement>(null);
  const showTabs = useTabVisibility();
  // Один ряд для всех папок. При смене страницы сохраняются прокрутка чипсов,
  // текущая заливка, обработчики и состояние редактирования.
  const chipsHost = useMemo(() => {
    const host = document.createElement('div');
    host.className = 'section-tabs';
    return host;
  }, [sharedField]);
  useLayoutEffect(() => () => {
    chipsHost.remove();
  }, [chipsHost]);

  useLayoutEffect(() => {
    const field = search.current;
    if (!sharedField || !field) return;
    return () => {
      field.style.removeProperty('--floating-shift');
    };
  }, [sharedField]);

  const setOffset = useCallback((value: number) => {
    const row = search.current;
    if (!row) return;
    const height = row.offsetHeight;
    const offset = Math.min(height, Math.max(0, value));
    const offsetValue = `${offset}px`;
    // Не пересчитываем стили всей ленты при смене папки.
    chipsHost.style.setProperty('--floating-shift', offsetValue);
    if (sharedField) row.style.setProperty('--floating-shift', offsetValue);
  }, [chipsHost, sharedField]);

  const reveal = useCallback((list: HTMLElement | null) => {
    showTabs(chipsHost, list ? () => {
      const height = search.current?.offsetHeight;
      return !!height && list.scrollTop > height + 1;
    } : undefined);
  }, [chipsHost, showTabs]);

  const dock = useCallback((list: HTMLElement | null) => {
    if (!list) return;
    const slot = list.querySelector(':scope > .sticky-tabs');
    if (slot && chipsHost.parentElement !== slot) slot.append(chipsHost);
    reveal(list);
  }, [chipsHost, reveal]);

  const sync = useCallback((list: HTMLElement | null) => {
    // В выдаче поле одно на все вкладки, чтобы при свайпе не терять фокус и клавиатуру.
    if (sharedField) setOffset(list?.scrollTop ?? 0);
    if (!chipsHost.isConnected) dock(list);
    else if (chipsHost.parentElement?.parentElement === list) reveal(list);
  }, [chipsHost, sharedField, setOffset, dock, reveal]);

  // Только во время горизонтального перехода капсула находится над обеими
  // страницами. По вертикали внутри списка её ведёт браузер (position: sticky).
  const follow = useCallback((trackSelector: string, position: number, via?: PositionVia) => {
    const pages = root.current?.querySelector(trackSelector)?.children;
    if (!pages?.length || !search.current) return;
    const p = Math.max(0, Math.min(pages.length - 1, position));
    const from = via?.from ?? Math.floor(p);
    const to = via?.to ?? Math.ceil(p);
    const t = Math.max(0, Math.min(1, via?.t ?? (p - from)));
    const list = (i: number) => pages[i]?.querySelector<HTMLElement>(':scope > *') ?? null;
    if (position === from || position === to) {
      dock(list(position));
      if (sharedField) setOffset(list(position)?.scrollTop ?? 0);
      return;
    }
    const header = root.current?.querySelector(':scope > :is(.chats-header, .send-sheet__filters)');
    if (header && chipsHost.parentElement !== header) {
      reveal(null);
      header.append(chipsHost);
    }
    const h = search.current.offsetHeight;
    const offset = (i: number) => Math.min(h, Math.max(0, list(i)?.scrollTop ?? 0));
    setOffset(offset(from) * (1 - t) + offset(to) * t);
  }, [root, chipsHost, sharedField, dock, reveal, setOffset]);
  return { search, sync, follow, chipsHost };
}
