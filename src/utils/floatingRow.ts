import { useCallback, useRef, useState, type RefObject } from 'react';

/** Синхронизирует строку поиска и капсулу с прокруткой активного списка. */
export function useFloatingSearch(root: RefObject<HTMLElement>) {
  const search = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const sync = useCallback((list: HTMLElement | null) => {
    const row = search.current;
    if (!row) return;
    const height = row.offsetHeight;
    const offset = Math.min(height, Math.max(0, list?.scrollTop ?? 0));
    root.current?.style.setProperty('--floating-search-offset', `${offset}px`);
    row.toggleAttribute('data-scrolled', offset > 0);
    setCollapsed(height > 0 && offset >= height);
  }, [root]);
  return { search, collapsed, sync };
}
