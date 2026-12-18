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
    const offsetValue = `${offset}px`;
    const style = root.current?.style;
    if (style && style.getPropertyValue('--floating-search-offset') !== offsetValue) {
      style.setProperty('--floating-search-offset', offsetValue);
    }
    row.toggleAttribute('data-scrolled', offset > 0);
    setCollapsed(height > 0 && offset >= height);
  }, [root]);
  return { search, collapsed, sync };
}
