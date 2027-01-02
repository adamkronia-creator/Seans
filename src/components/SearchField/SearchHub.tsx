import { createPortal } from 'react-dom';
import { useTabVisibility } from '../../utils/floatingRow';
import { useListMotion } from '../../utils/listMotion';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { followChips, type PositionVia } from '../../utils/followChips';
import { centerChips } from '../../utils/centerChips';
import { SwipePager } from '../SwipePager/SwipePager';
import { useLayer } from '../../utils/layer';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconBookmarkMk } from '../ChatItem/ChatIcons';
import { Badge } from '../Badge/Badge';
import { chipGreen } from '../Chip/collectionPaint';
import { isWhiteBackground } from '../../utils/appearance';
import { Chip } from '../Chip/Chip';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import './SearchHub.css';

type Scope = 'chats' | 'test' | 'task';
type Entry = {
  id: string;
  name: string;
  short?: string;
  image?: string;
  note?: string;
  kind?: 'channel' | 'group' | 'person' | 'saved';
  unread?: number;
};

// В истории хранятся только идентификаторы. Названия и доступность берём из текущего списка.
const key = (scope: Scope) => 'seans-search-recent-v1-' + scope;
const cache = new Map<Scope, string[]>();

function read(scope: Scope) {
  const cached = cache.get(scope);
  if (cached) return cached;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key(scope)) ?? 'null');
    if (Array.isArray(saved)) return saved.filter((id): id is string => typeof id === 'string');
  } catch { /* Хранилище недоступно */ }
  return undefined;
}

function save(scope: Scope, ids: string[]) {
  cache.set(scope, ids);
  try { localStorage.setItem(key(scope), JSON.stringify(ids)); } catch { /* До конца сессии */ }
}

export function recordVisit(scope: Scope, id: string, initial: string[] = []) {
  save(scope, [id, ...(read(scope) ?? initial).filter((other) => other !== id)].slice(0, 20));
}

function Picture({ item }: { item: Entry }) {
  return item.image ? <img className="hub-picture" src={item.image} alt="" /> :
    <span className="hub-picture"><IconBookmarkMk /></span>;
}

function ResultRows({ children, removable, active }: { children: ReactNode; removable?: boolean; active: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  useListMotion(list, { leave: removable });
  return <div ref={active ? list : null} className="hub-matches" data-list-size="small">{children}</div>;
}

interface SearchPage {
  id: string;
  label: string;
  entries: Entry[];
  tools: ReactNode;
  filtered: boolean;
}

interface Props {
  pager?: { pages: SearchPage[]; index: number; editing?: boolean; onSelect: (index: number) => void; label: string };
  keyboardOverlay?: boolean;
  chipsHost?: HTMLElement | null;
  onListScroll?: (list: HTMLElement | null) => void;
  onPagePosition?: (position: number, via?: PositionVia) => void;
  emptyRecent?: { title: string; text: string };
  scope: Scope;
  query: string;
  entries: Entry[];

  initial?: string[];
  onClose: () => void;
  onOpen: (id: string, origin: HTMLElement) => void;
  renderRow?: (id: string, open: (origin: HTMLElement) => void, recent?: { selected: boolean; select: () => void }) => ReactNode;
  removalDock?: (remove: () => void, cancel: () => void) => ReactNode;
  resultsLabel?: string;
  emptyText?: string;
  notice?: ReactNode;
  tools?: ReactNode;
  topics?: ReactNode;
  filterKey?: string;
  dock?: ReactNode;
  showAll?: boolean;
}

export function SearchHub({
  scope, query, entries, initial = [], onClose, onOpen, renderRow, removalDock, resultsLabel = 'Результаты',
  emptyText, emptyRecent, notice, tools, topics, filterKey, dock, showAll, pager, keyboardOverlay, chipsHost, onListScroll, onPagePosition,
}: Props) {
  const { top } = useLayer();
  const [selected, setSelected] = useState<string | null>(null);
  const cancel = useCallback(() => setSelected(null), []);
  const back = selected ? cancel : onClose;
  useBackHandler(true, back);
  useEffect(() => top ? guardBack(back) : undefined, [top, back]);
  const [chatIndex, setChatIndex] = useState(0);
  const index = pager?.index ?? chatIndex;
  const setIndex = pager?.onSelect ?? setChatIndex;
  const [drag, setDrag] = useState<number | null>(null);
  const [recent, setRecent] = useState(() => read(scope) ?? initial);
  useLayoutEffect(() => {
    const saved = read(scope);
    if (top && saved) setRecent(saved);
  }, [scope, top]);
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const showTabs = useTabVisibility();
  useLayoutEffect(() => {
    showTabs(tabs.current);
  }, [index, query, filterKey, showTabs]);
  const categories = pager?.pages ?? [
    { id: 'all', label: 'Чаты' }, { id: 'group', label: 'Общие чаты' }, { id: 'channel', label: 'Каналы' },
  ];
  const position = useRef(index);
  const onPosition = useCallback((value: number, via?: PositionVia) => {
    position.current = value;
    onPagePosition?.(value, via);
    const row = tabs.current;
    if (!row) return;
    followChips(row.querySelectorAll<HTMLElement>('.chip'), value, via);
    centerChips(row, value, '.chip', via, true);
  }, [onPagePosition]);
  useLayoutEffect(() => {
    const row = tabs.current;
    if (!row) return;
    const observer = new ResizeObserver(() => onPosition(position.current));
    observer.observe(row);
    row.querySelectorAll('.chip').forEach((chip) => observer.observe(chip));
    return () => observer.disconnect();
  }, [onPosition]);
  useLayoutEffect(() => {
    // В раскрытой группе следующий чип должен оставаться под пальцем.
    root.current?.querySelectorAll('.hub-results').forEach((list) => {
      if (!pager?.editing || list.closest('[inert]')) list.scrollTop = 0;
    });
  }, [scope, query, filterKey, showAll, pager?.editing]);
  useLayoutEffect(() => {
    onListScroll?.(root.current?.querySelector<HTMLElement>('.hub-results:not([inert] *)') ?? null);
  }, [onListScroll, index, scope, query, filterKey, showAll, pager?.editing]);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const node = root.current;
    if (!viewport || !node) return;
    const fit = () => {
      const bottom = node.parentElement?.getBoundingClientRect().bottom ?? innerHeight;
      const covered = Math.max(0, bottom - viewport.offsetTop - viewport.height);
      // Как у выбора заданий для сборника, клавиатура добавляет только запас прокрутки.
      if (keyboardOverlay) {
        node.style.setProperty('--keyboard-cover', covered > 80 ? covered + 'px' : '');
        return;
      }
      node.style.bottom = covered + 'px';
      node.toggleAttribute('data-keyboard', covered > 80);
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [keyboardOverlay]);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const visits = recent.flatMap((id) => byId.get(id) ?? []);
  const canSelect = top && !index && !showAll && !query.trim() && !filterKey && !pager?.pages[0]?.filtered;
  useLayoutEffect(() => {
    if (selected && (!canSelect || !recent.includes(selected))) cancel();
  }, [canSelect, recent, selected, cancel]);
  const shortcuts = entries.filter((entry) => entry.kind === 'person');
  const selectRecent = (id: string) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setSelected(id);
  };
  const updateRecent = (ids: string[]) => {
    save(scope, ids);
    setRecent(ids);
  };
  const button = (entry: Entry, shortcut: boolean) => (
    <button type="button" className={shortcut ? 'hub-shortcut' : 'hub-row'} key={entry.id} data-row={shortcut ? undefined : entry.id}
      aria-label={entry.name} aria-description={shortcut && entry.unread ? `Непрочитанных сообщений: ${entry.unread}` : entry.note}
      onClick={(event) => onOpen(entry.id, event.currentTarget)}>
      {shortcut ? (
        <>
          <span className="hub-contact">
            <Picture item={entry} />
            <Badge count={entry.unread ?? 0} />
          </span>
          <span>{entry.short || entry.name}</span>
        </>
      ) : (
        <>
          <Picture item={entry} />
          <span className="hub-caption"><strong>{entry.name}</strong>{entry.note && <span>{entry.note}</span>}</span>
        </>
      )}
    </button>
  );

  const results = (id = 'all', page?: SearchPage) => {
    const typed = showAll || !!query.trim() || (page?.filtered ?? Boolean(filterKey));
    const recentMode = !typed && id === 'all';
    const rows = recentMode ? visits : page?.entries ?? entries.filter((entry) => id === 'all' || entry.kind === id);
    const emptySearch = typed && !rows.length && emptyText;
    const hint = emptySearch || (recentMode
      ? emptyRecent?.text ?? 'Откройте результат поиска, чтобы сохранить его здесь.'
      : filterKey ? 'Измените запрос или снимите фильтры.'
      : typed ? 'Попробуйте другой запрос.' : 'Попробуйте выбрать другой раздел.');
    // При уточнении запроса двигаем только изменившиеся строки.
    const mode = recentMode ? 'recent' : typed ? 'search' : 'category';
    return (
      <div className="hub-results" onScroll={event => {
        const list = event.currentTarget;
        if (list.closest('[inert]')) return;
        onListScroll?.(list);
        if (isWhiteBackground() && !chipsHost) {
          showTabs(tabs.current, () => list.scrollTop > (tabs.current?.offsetHeight ?? 0));
        }
      }}>
        {chipsHost && <div className="sticky-tabs" data-no-page-swipe />}
        {page ? page.tools : tools}
        <div className="hub-content" key={mode}>
          {recentMode && topics}
          {recentMode && shortcuts.length > 0 && (
            <>
              <h2 className="hub-heading">Контакты</h2>
              <div className="hub-strip" data-hscroll aria-label="Контакты">
                {shortcuts.map((entry) => button(entry, true))}
              </div>
            </>
          )}
          {(recentMode || typed) && !emptySearch && (
            <div className="hub-heading">
              <h2 aria-live="polite">
                {recentMode ? 'Недавние' : resultsLabel}
                {!recentMode && <Badge count={rows.length} variant="neutral" showZero />}
              </h2>
              {recentMode && !selected && visits.length > 0 && <button type="button" className="hub-clear" onClick={() => updateRecent([])}>Очистить</button>}
            </div>
          )}
          {!recentMode && !emptySearch && notice}
          {rows.length ? <ResultRows active={!pager || pager.pages[index] === page} removable={recentMode && !!removalDock}>{rows.map((entry) => renderRow
            ? renderRow(entry.id, (origin) => {
                if (!recentMode || !selected) onOpen(entry.id, origin);
                else if (selected === entry.id) cancel();
                else selectRecent(entry.id);
              }, recentMode && removalDock ? {
                selected: selected === entry.id,
                select: () => selectRecent(entry.id),
              } : undefined)
            : button(entry, false))}</ResultRows> : (
            <ChatEmpty scene="search" title={recentMode ? emptyRecent?.title ?? 'История поиска пуста' : typed ? 'Ничего не найдено' : 'Пока пусто'}
              text={hint} />
          )}
        </div>
      </div>
    );
  };

  if (scope !== 'chats' && !pager) {
    return (
      <section ref={root} className="search-hub" aria-label="Поиск">
        {results()}
        {dock}
      </section>
    );
  }

  const pages = categories.map(({ id }, i) => ({ key: id, node: results(id, pager?.pages[i]) }));

  const tabRow = (
    <div ref={tabs} className="screen-header__chips hub-tabs" data-hscroll role="group" aria-label={pager?.label ?? 'Раздел поиска'}>
      <span className="chips-pill" aria-hidden="true" />
      {categories.map(({ id, label }, i) => (
        <Chip key={id} tone="chat" follow paint={isWhiteBackground() ? chipGreen : undefined}
          active={(drag ?? index) === i}
          onClick={() => setIndex(i)}>{label}</Chip>
      ))}
    </div>
  );

  return (
    <section ref={root} className="search-hub" aria-label="Поиск">
      {chipsHost ? createPortal(tabRow, chipsHost) : tabRow}
      <SwipePager boundedSwipe={!!pager} index={index} pages={pages} onIndexChange={setIndex} onPosition={onPosition}
        onDrag={(value) => setDrag(value === null ? null : Math.max(0, Math.min(pages.length - 1, Math.round(value))))} />
      {selected && canSelect && removalDock
        ? removalDock(() => updateRecent(recent.filter((id) => id !== selected)), cancel)
        : dock}
    </section>
  );
}
