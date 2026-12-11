import { useCallback, useRef, useState, type RefObject } from 'react';

/** Вертикальный сдвиг и плавное затухание ряда, который уходит под шапку при прокрутке. */
export function floatingRowProgress(height: number, scrollTop: number) {
  const offset = Math.min(height, Math.max(0, scrollTop));
  const visible = 1 - offset / Math.max(1, height);
  return { offset, opacity: visible * visible * (3 - 2 * visible) };
}

/** Синхронизирует строку поиска и капсулу с прокруткой активного списка. */
export function useFloatingSearch(root: RefObject<HTMLElement>) {
  const search = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const sync = useCallback((list: HTMLElement | null) => {
    const row = search.current;
    if (!row) return;
    const height = row.offsetHeight;
    const { offset, opacity } = floatingRowProgress(height, list?.scrollTop ?? 0);
    root.current?.style.setProperty('--floating-search-offset', `${offset}px`);
    root.current?.style.setProperty('--floating-search-opacity', String(opacity));
    setCollapsed(height > 0 && offset >= height);
  }, [root]);
  return { search, collapsed, sync };
}
