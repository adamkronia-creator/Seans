import { useLayer } from './layer';
import type { PositionVia } from './followChips';
import { isWhiteBackground } from './appearance';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Синхронизирует строку поиска и капсулу с прокруткой активного списка. */
export function useFloatingSearch(root: RefObject<HTMLElement>) {
  const search = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const { top } = useLayer();
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const setOffset = useCallback((value: number) => {
    const row = search.current;
    if (!row) return;
    const height = row.offsetHeight;
    const offset = Math.min(height, Math.max(0, value));
    const offsetValue = `${offset}px`;
    const style = root.current?.style;
    if (style && style.getPropertyValue('--floating-search-offset') !== offsetValue) {
      style.setProperty('--floating-search-offset', offsetValue);
    }
    // Только в главных списках. Как и дата в чате, закреплённые чипсы
    // видны при прокрутке и освобождают место после секунды покоя.
    const host = root.current;
    if (isWhiteBackground() && host?.matches('.messages--dialogs, .catalog-library')) {
      window.clearTimeout(timer.current);
      host.removeAttribute('data-chips-faded');
      if (top && height && offset >= height) {
        timer.current = window.setTimeout(() => host.setAttribute('data-chips-faded', ''), 1000);
      }
    }
    row.toggleAttribute('data-scrolled', offset > 0);
    setCollapsed(height > 0 && offset >= height);
  }, [root, top]);
  const sync = useCallback((list: HTMLElement | null) => setOffset(list?.scrollTop ?? 0), [setOffset]);

  // У каждой страницы своя прокрутка. Смешиваем только видимую часть строки поиска,
  // иначе длинный список удерживал бы её скрытой до последнего кадра.
  const follow = useCallback((trackSelector: string, position: number, via?: PositionVia) => {
    const pages = root.current?.querySelector(trackSelector)?.children;
    if (!pages?.length || !search.current) return;
    const h = search.current.offsetHeight;
    const p = Math.max(0, Math.min(pages.length - 1, position));
    const from = via?.from ?? Math.floor(p);
    const to = via?.to ?? Math.ceil(p);
    const t = Math.max(0, Math.min(1, via?.t ?? (p - from)));
    const offset = (i: number) => Math.min(h, Math.max(0, pages[i]?.firstElementChild?.scrollTop ?? 0));
    setOffset(offset(from) * (1 - t) + offset(to) * t);
  }, [root, setOffset]);
  return { search, collapsed, sync, follow };
}
