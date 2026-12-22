import { useId, useLayoutEffect, useRef } from 'react';
import { IconClose } from '../../components/ChatParts/ChatIcons';
import { FavoriteButton } from '../../components/LibraryCard/FavoriteButton';
import { Highlight } from '../../components/LibraryFilters/Highlight';
import type { FilterToken } from '../../components/LibraryFilters/ResultsBar';
import { facetCounts, type Catalog, type Entry, type ViewQuery } from '../../data/libraryQuery';
import { toggleOption } from '../../data/libraryView';
import { TASK_META } from '../../data/libraryMeta';
import { taskNote } from '../../data/taskNote';
import { getTaskVariant } from '../../data/taskVariants';
import type { SearchResult } from '../../utils/searchIndex';
import Arrow from '../../assets/icons/solar/alt-arrow-down.svg?react';
import Trash from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import './TaskSearch.css';

export const TASK_HINTS = ['Например, тревога', 'Например, самокритика', 'Например, дневник мыслей'];

const groups = [
  ['time', 'Время'], ['domain', 'Тема'], ['approach', 'Подход'], ['shape', 'Формат'],
];

interface QuickProps {
  catalog: Catalog;
  scope: string[];
  view: ViewQuery;
  tokens: FilterToken[];
  expanded: string | null;
  onExpand: (id: string | null) => void;
  onMore: () => void;
}

const label = (text: string) => text.replace('5-15', '5–15');

export function TaskFilters({ catalog, scope, view, tokens, expanded, onExpand, onMore }: QuickProps) {
  const row = useRef<HTMLDivElement>(null);
  const panel = useId();
  const facet = catalog.facets.find((f) => f.id === expanded);
  const counts = facet && facetCounts(catalog, view, scope)[facet.id];
  useLayoutEffect(() => {
    if (!expanded && row.current) row.current.scrollLeft = 0;
    row.current?.querySelector('[aria-expanded=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tokens, expanded]);

  const trigger = (id: string) => ({
    'aria-expanded': expanded === id,
    'aria-controls': expanded === id ? panel : undefined,
    onClick: () => onExpand(expanded === id ? null : id),
  });

  return (
    <div className="hub-filters task-filters">
      <div className="hub-strip task-filters__row" role="group" aria-label="Быстрые фильтры" ref={row} data-hscroll>
        {tokens.map((token) => (
          <span className="task-filter-picked" key={token.key}>
            <button type="button" {...trigger(token.facet)}>{label(token.label)}</button>
            <button type="button" aria-label={`Убрать фильтр: ${token.group} — ${token.label}`} onClick={token.onRemove}>
              <IconClose aria-hidden="true" />
            </button>
          </span>
        ))}
        {groups.map(([id, title]) => !view.filters[id]?.length && catalog.facets.some((f) => f.id === id) && (
          <button key={id} type="button" {...trigger(id)}>{title}<Arrow aria-hidden="true" /></button>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={onMore}>Ещё<Arrow aria-hidden="true" /></button>
      </div>
      {facet && (
        <div className="task-filters__options" key={facet.id} id={panel} role="group" aria-label={facet.label}>
          {facet.options.map((option) => {
            const active = !!view.filters[facet.id]?.includes(option.id);
            return (
              <button key={option.id} type="button" aria-pressed={active} disabled={!active && !counts?.[option.id]}
                onClick={() => toggleOption('task', facet.id, option.id)}>
                {label(option.label)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RowProps {
  entry: Entry;
  search?: SearchResult | null;
  favorite: boolean;
  onFavorite: () => void;
  onOpen: (origin: HTMLElement) => void;
  onRemove?: () => void;
}

export function TaskSearchRow({ entry: { item, d }, search, favorite, onFavorite, onOpen, onRemove }: RowProps) {
  const variant = getTaskVariant(item.id);
  const duration = variant?.duration || TASK_META[variant?.baseId ?? item.id]?.duration;
  const facts = [d.approaches[0], duration, d.format].filter(Boolean).join(' · ');
  const hit = search?.hits.get(item.id);
  const reason = hit?.via ? `По смыслу «${hit.via}»` : hit?.field === 'phrase' ? `«${hit.text}»` : undefined;
  return (
    <div className="task-match" data-row={item.id} data-hscroll={onRemove ? '' : undefined}>
      <div className="task-match__body">
        <button type="button" className="hub-row" onClick={(event) => onOpen(event.currentTarget)}>
          <img className="hub-picture" src={item.icon} alt="" draggable={false} />
          <span className="hub-caption">
            <strong><Highlight text={item.title} words={search?.words} /></strong>
            <span className="task-match__note"><Highlight text={taskNote(item)} words={search?.words} /></span>
            {!onRemove && facts && <span className="task-match__facts"><Highlight text={facts} words={search?.words} /></span>}
            {reason && <span className="task-match__reason"><Highlight text={reason} words={search?.words} /></span>}
          </span>
        </button>
        <FavoriteButton plain title={item.title} favorite={favorite} onToggle={onFavorite} />
      </div>
      {onRemove && (
        <button type="button" className="task-match__remove" aria-label={`Убрать из недавних — ${item.title}`} onClick={onRemove}>
          <Trash aria-hidden="true" />
          Убрать
        </button>
      )}
    </div>
  );
}

export function SearchNotice({ search }: { search?: SearchResult | null }) {
  if (!search?.fixes.length && !search?.partial) return null;
  return (
    <div className="task-search-notice" role="status">
      {search.fixes.map(({ from, to }) => `Показано для «${to}» вместо «${from}»`).join('. ')}
      {search.partial && <div>Совпала часть слов запроса</div>}
    </div>
  );
}
