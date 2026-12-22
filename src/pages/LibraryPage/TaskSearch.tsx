import { useId, useLayoutEffect, useRef } from 'react';
import { IconClose } from '../../components/ChatParts/ChatIcons';
import { FavoriteButton } from '../../components/LibraryCard/FavoriteButton';
import { Highlight } from '../../components/LibraryFilters/Highlight';
import type { FilterToken } from '../../components/LibraryFilters/ResultsBar';
import { facetCounts, type Catalog, type Entry, type ViewQuery } from '../../data/libraryQuery';
import { toggleOption } from '../../data/libraryView';
import { NONE } from '../../data/libraryMeta';
import { taskNote } from '../../data/taskNote';
import { Chip } from '../../components/Chip/Chip';
import type { SearchResult } from '../../utils/searchIndex';
import Trash from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import './TaskSearch.css';

export const TASK_HINTS = ['Например, тревога', 'Например, самокритика', 'Например, дневник мыслей'];

interface QuickProps {
  catalog: Catalog;
  scope: string[];
  view: ViewQuery;
  tokens: FilterToken[];
  expanded: string | null;
  onExpand: (id: string | null) => void;
}

const label = (text: string) => text.replace('5-15', '5–15');

export function TaskFilters({ catalog, scope, view, tokens, expanded, onExpand }: QuickProps) {
  const row = useRef<HTMLDivElement>(null);
  const panel = useId();
  const approaches = catalog.facets.find((f) => f.id === 'approach')?.options.filter((o) => o.id !== NONE) ?? [];
  const facet = catalog.facets.find((f) => f.id === expanded);
  const counts = facet && facetCounts(catalog, view, scope)[facet.id];
  const selected = view.filters.approach;
  const last = selected?.[selected.length - 1];
  const index = approaches.findIndex((o) => o.id === last);
  useLayoutEffect(() => {
    const strip = row.current;
    if (!strip) return;
    if (index < 0) strip.scrollLeft = 0;
    else strip.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  return (
    <>
      <div className="task-approaches">
        <div className="screen-header__chips" role="group" aria-label="Психологические подходы" ref={row} data-hscroll>
          {approaches.map((option) => (
            <Chip key={option.id} active={!!selected?.includes(option.id)} onClick={() => {
              onExpand(null);
              toggleOption('task', 'approach', option.id);
            }}>{option.label}</Chip>
          ))}
        </div>
      </div>
      {tokens.length > 0 && (
        <div className="task-picked" role="group" aria-label="Выбранные фильтры">
          {tokens.map((token) => (
            <span className="task-filter-picked" key={token.key}>
              <button type="button" aria-expanded={expanded === token.facet}
                aria-controls={expanded === token.facet ? panel : undefined}
                onClick={() => onExpand(expanded === token.facet ? null : token.facet)}>
                {label(token.label)}
              </button>
              <button type="button" aria-label={`Убрать фильтр: ${token.group} — ${token.label}`} onClick={() => {
                if (expanded === token.facet) onExpand(null);
                token.onRemove();
              }}>
                <IconClose aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {facet && (
        <div className="task-filter-options filter-group__chips" key={facet.id} id={panel} role="group" aria-label={facet.label}>
          {facet.options.map((option) => {
            const active = !!view.filters[facet.id]?.includes(option.id);
            const count = counts?.[option.id] ?? 0;
            return (
              <Chip key={option.id} active={active} count={count} disabled={!active && !count}
                onClick={() => {
                  toggleOption('task', facet.id, option.id);
                  if (active && view.filters[facet.id].length === 1) onExpand(null);
                }}>
                {label(option.label)}
              </Chip>
            );
          })}
        </div>
      )}
    </>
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

export function TaskSearchRow({ entry: { item }, search, favorite, onFavorite, onOpen, onRemove }: RowProps) {
  return (
    <div className="task-match" data-row={item.id} data-hscroll={onRemove ? '' : undefined}>
      <div className="task-match__body">
        <button type="button" className="hub-row" onClick={(event) => onOpen(event.currentTarget)}>
          <img className="hub-picture" src={item.icon} alt="" draggable={false} />
          <span className="hub-caption">
            <strong><Highlight text={item.title} words={search?.words} /></strong>
            <span className="task-match__note"><Highlight text={taskNote(item)} words={search?.words} /></span>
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
