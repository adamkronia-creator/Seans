import { useLayer } from './layer';
import type { PositionVia } from './followChips';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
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
export function useFloatingSearch(root: RefObject<HTMLElement>, sticky: boolean | 'shared-field' | 'persistent' = false) {
  const search = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const showTabs = useTabVisibility();
  // Один ряд для всех папок. При смене страницы сохраняются прокрутка чипсов,
  // текущая заливка, обработчики и состояние редактирования.
  const chipsHost = useMemo(() => {
    if (!sticky) return null;
    const host = document.createElement('div');
    host.className = 'section-tabs';
    return host;
  }, [sticky]);
  useLayoutEffect(() => () => {
    chipsHost?.remove();
  }, [chipsHost]);

  useLayoutEffect(() => {
    const field = search.current;
    if (sticky !== 'shared-field' || !field) return;
    return () => {
      field.style.removeProperty('--floating-shift');
      field.removeAttribute('data-scrolled');
    };
  }, [sticky]);

  const setOffset = useCallback((value: number) => {
    const row = search.current;
    if (!row) return;
    const height = row.offsetHeight;
    const offset = Math.min(height, Math.max(0, value));
    const offsetValue = `${offset}px`;
    if (chipsHost) {
      // Не пересчитываем стили всей ленты при смене папки.
      chipsHost.style.setProperty('--floating-shift', offsetValue);
      if (sticky === 'shared-field') row.style.setProperty('--floating-shift', offsetValue);
      else return;
    }
    const style = !chipsHost && root.current?.style;
    if (style && style.getPropertyValue('--floating-search-offset') !== offsetValue) {
      style.setProperty('--floating-search-offset', offsetValue);
    }
    row.toggleAttribute('data-scrolled', offset > 0);
    setCollapsed(height > 0 && offset >= height);
  }, [root, chipsHost, sticky]);

  const reveal = useCallback((list: HTMLElement | null) => {
    if (sticky === 'persistent') return;
    showTabs(chipsHost, list ? () => {
      const height = search.current?.offsetHeight;
      return !!height && list.scrollTop > height + 1;
    } : undefined);
  }, [chipsHost, showTabs, sticky]);

  const dock = useCallback((list: HTMLElement | null) => {
    if (!chipsHost || !list) return;
    const slot = list.querySelector(':scope > .sticky-tabs');
    if (slot && chipsHost.parentElement !== slot) slot.append(chipsHost);
    reveal(list);
  }, [chipsHost, reveal]);

  const sync = useCallback((list: HTMLElement | null) => {
    // В выдаче поле одно на все вкладки, чтобы при свайпе не терять фокус и клавиатуру.
    if (!chipsHost || sticky === 'shared-field') setOffset(list?.scrollTop ?? 0);
    if (!chipsHost) return;
    if (!chipsHost.isConnected) dock(list);
    else if (chipsHost.parentElement?.parentElement === list) reveal(list);
  }, [chipsHost, sticky, setOffset, dock, reveal]);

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
    if (chipsHost) {
      if (position === from || position === to) {
        dock(list(position));
        if (sticky === 'shared-field') setOffset(list(position)?.scrollTop ?? 0);
        return;
      }
      const header = root.current?.querySelector(':scope > :is(.chats-header, .send-sheet__filters)');
      if (header && chipsHost.parentElement !== header) {
        reveal(null);
        header.append(chipsHost);
      }
    }
    const h = search.current.offsetHeight;
    const offset = (i: number) => Math.min(h, Math.max(0, list(i)?.scrollTop ?? 0));
    setOffset(offset(from) * (1 - t) + offset(to) * t);
  }, [root, chipsHost, sticky, dock, reveal, setOffset]);
  return { search, collapsed, sync, follow, chipsHost };
}
