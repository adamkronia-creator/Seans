import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isWhiteBackground } from '../../utils/appearance';
import { useFloatingSearch } from '../../utils/floatingRow';
import { useChipPill } from '../../utils/useChipPill';
import { SearchField } from '../SearchField/SearchField';
import { SwipePager } from '../SwipePager/SwipePager';
import './SendSheet.css';

interface RecipientPagerProps {
  picker?: boolean;
  label: string;
  placeholder: string;
  query: string;
  onQuery: (value: string) => void;
  index: number;
  onIndexChange: (tab: number) => void;
  pages: { key: string; node: ReactNode }[];
  children: ReactNode;
  footer?: ReactNode;
}

/** Общий список для отправки и добавления в папки. У каждой вкладки своя прокрутка,
 * запрос общий, а капсула переходит между списками так же, как в библиотеках. */
export function RecipientPager({
  picker, label, placeholder, query, onQuery, index, onIndexChange, pages, children, footer,
}: RecipientPagerProps) {
  const root = useRef<HTMLDivElement>(null);
  const pageKey = pages.map(page => page.key).join('|');
  const { row, onPosition } = useChipPill(pageKey);
  const { search, collapsed, sync, follow, chipsHost } = useFloatingSearch(root, isWhiteBackground());

  useLayoutEffect(() => {
    // Сброс прокрутки без перемонтирования поля, чтобы не потерять фокус и клавиатуру.
    if (chipsHost || picker) root.current?.querySelectorAll('.send-sheet__recipients').forEach(list => { list.scrollTop = 0; });
  }, [chipsHost, picker, query]);
  useLayoutEffect(() => {
    sync(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > .send-sheet__recipients') ?? null);
  }, [pageKey, index, query, sync]);

  const field = <SearchField value={query} onChange={onQuery} placeholder={placeholder} onClear={() => onQuery('')} />;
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
        {chipsHost && <>
          <div className="send-sheet__search sheet-menu-search">{field}</div>
          <div className="sticky-tabs" />
        </>}
        {node}
      </div>
    ),
  }));

  return (
    <div className="send-sheet__content" ref={root}>
      <div className="send-sheet__filters sheet-menu-search">
        <div className="send-sheet__search" ref={search} {...({ inert: collapsed ? '' : undefined } as object)}>
          {!chipsHost && field}
        </div>
        {chipsHost ? createPortal(chips, chipsHost) : chips}
      </div>
      <SwipePager key={pageKey} className="send-sheet__pager" pages={lists} index={index} onIndexChange={onIndexChange}
        onPosition={(position, via) => {
          if (chipsHost || picker) follow('.send-sheet__pager .swipe-pager__track', position, via);
          onPosition(position, via);
        }} />
      {footer}
    </div>
  );
}
