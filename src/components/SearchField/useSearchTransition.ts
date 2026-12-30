import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';

function fieldTop(root: HTMLElement) {
  const field = root.querySelector('.floating-search .search-field, .swipe-pager__page:not([inert]) .list-search .search-field');
  return field?.getBoundingClientRect().top;
}

/** При смене режима поле переходит из прокручиваемого списка в шапку и обратно.
 * Замеряем фактическую позицию до смены DOM, в том числе при прерванном переходе. */
export function useSearchTransition(root: RefObject<HTMLElement>, initial: boolean | (() => boolean) = false) {
  const [searching, setSearching] = useState(initial);
  const from = useRef<number>();
  const change = useCallback((next: boolean) => {
    const page = root.current;
    if (page && isWhiteBackground() && !reducedMotion()) from.current = fieldTop(page);
    setSearching(next);
  }, [root]);

  useLayoutEffect(() => {
    const page = root.current;
    const top = from.current;
    from.current = undefined;
    if (!page || top === undefined) return;
    const target = fieldTop(page);
    if (target === undefined || Math.abs(target - top) < 1) return;

    // Капсула едет вместе с полем. Панель действий у нижнего края остаётся на месте.
    const rows = page.querySelectorAll(searching
      ? ':scope > .chats-header > .floating-search, :scope > .search-hub > :is(.hub-tabs, .swipe-pager)'
      : ':scope.messages--dialogs > .chats-header, :scope > :is(.swipe-pager, .library-page__body)');
    const animations = Array.from(rows, row => row.animate(
      [{ translate: `0 ${top - target}px` }, { translate: '0 0' }],
      { duration: 240, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' },
    ));
    return () => animations.forEach(animation => animation.cancel());
  }, [root, searching]);

  return [searching, change] as const;
}
