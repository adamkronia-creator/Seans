import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useFloatingSearch } from '../../utils/floatingRow';
import { useChipPill } from '../../utils/useChipPill';
import { SearchField } from '../SearchField/SearchField';
import { SwipePager } from '../SwipePager/SwipePager';
import './SendSheet.css';

interface RecipientPagerProps {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (value: string) => void;
  index: number;
  onIndexChange: (tab: number) => void;
  pages: { key: string; node: ReactNode }[];
  children: ReactNode;
  intro?: ReactNode;
}

/** Общий список для отправки и добавления в папки. У каждой вкладки своя прокрутка,
 * запрос общий, а капсула переходит между списками так же, как в библиотеках. */
export function RecipientPager({
  label, placeholder, query, onQuery, index, onIndexChange, pages, children, intro,
}: RecipientPagerProps) {
  const root = useRef<HTMLDivElement>(null);
  const pageKey = pages.map(page => page.key).join('|');
  const { row, onPosition } = useChipPill(pageKey);
  const { search, collapsed, sync, follow, chipsHost } = useFloatingSearch(root);

  useLayoutEffect(() => {
    // Сброс прокрутки без перемонтирования поля, чтобы не потерять фокус и клавиатуру.
    root.current?.querySelectorAll('.send-sheet__recipients').forEach(list => { list.scrollTop = 0; });
  }, [query]);
  useLayoutEffect(() => {
    sync(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > .send-sheet__recipients') ?? null);
  }, [pageKey, index, query, sync]);

  const field = <SearchField inline value={query} onChange={onQuery} placeholder={placeholder} />;
  const chips = (
    <div className="screen-header__chips send-sheet__folders" ref={row} role="group" aria-label={label} data-hscroll>
      <span className="chips-pill" aria-hidden="true" />
      {children}
    </div>
  );
  const lists = pages.map(({ key, node }, tab) => ({
    key,
    node: (
      <div className="send-sheet__recipients" data-sheet-scroll
        onScroll={tab === index ? event => sync(event.currentTarget) : undefined}>
        <div className="send-sheet__search sheet-menu-search">{field}</div>
        <div className="sticky-tabs" />
        {intro}
        {node}
      </div>
    ),
  }));

  return (
    <div className="send-sheet__content" ref={root}>
      <div className="send-sheet__filters sheet-menu-search">
        <div className="send-sheet__search" ref={search} {...({ inert: collapsed ? '' : undefined } as object)} />
        {createPortal(chips, chipsHost)}
      </div>
      <SwipePager key={pageKey} className="send-sheet__pager" pages={lists} index={index} onIndexChange={onIndexChange}
        onPosition={(position, via) => {
          follow('.send-sheet__pager .swipe-pager__track', position, via);
          onPosition(position, via);
        }} />
    </div>
  );
}
