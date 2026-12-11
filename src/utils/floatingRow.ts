import { useCallback, type RefObject } from 'react';

/** Передаёт прокрутку активного списка в разметку плавающей капсулы. */
export function useFloatingChips(root: RefObject<HTMLElement>) {
  return useCallback((list: HTMLElement | null) => {
    root.current?.style.setProperty('--floating-scroll', `${Math.max(0, list?.scrollTop ?? 0)}px`);
  }, [root]);
}
