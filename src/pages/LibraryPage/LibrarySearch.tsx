import { Button } from '../../components/Controls/Button';
import { materialAvatar } from '../../utils/materialArt';
import { useId, useLayoutEffect, useRef } from 'react';
import { reducedMotion } from '../../utils/swipe';
import { flip } from '../../utils/flip';
import { IconClose } from '../../components/ChatParts/ChatIcons';
import { FavoriteButton } from '../../components/LibraryCard/FavoriteButton';
import { Highlight } from '../../components/LibraryFilters/Highlight';
import type { FilterToken } from '../../components/LibraryFilters/ResultsBar';
import { facetCounts, type Catalog, type Filters, type ViewQuery } from '../../data/libraryQuery';
import { toggleOption } from '../../data/libraryView';
import type { LibraryItem } from '../../data/library';
import { Chip } from '../../components/Chip/Chip';
import type { SearchResult } from '../../utils/searchIndex';
import { useLongPress } from '../../utils/useLongPress';
import './LibrarySearch.css';

export const SEARCH_HINTS = {
  task: ['Например, тревога', 'Например, самокритика', 'Например, дневник мыслей'],
  test: ['Например, тревога', 'Например, PHQ-9', 'Например, самооценка'],
};

export function filterTokens(catalog: Catalog, filters: Filters): FilterToken[] {
  return catalog.facets.flatMap((facet) =>
    (filters[facet.id] ?? []).map((option) => ({
      key: `${facet.id}:${option}`,
      facet: facet.id,
      label: facet.options.find((o) => o.id === option)?.label ?? option,
      group: facet.label,
      onRemove: () => toggleOption(catalog.kind, facet.id, option),
    })),
  );
}

interface QuickProps {
  catalog: Catalog;
  scope: string[];
  view: ViewQuery;
  tokens: FilterToken[];
  expanded: string | null;
  onExpand: (id: string | null) => void;
}

// Высота зависит от переносов чипсов. При быстром повторном нажатии
// начинаем с видимой высоты, даже если предыдущее движение ещё не кончилось.
function useFilterMotion(key: string) {
  const box = useRef<HTMLDivElement>(null);
  const previous = useRef<{ width: number; height: number; left: Map<HTMLElement, number>; top: Map<HTMLElement, number> }>();
  const motion = useRef<Animation>();
  useLayoutEffect(() => {
    const node = box.current;
    if (!node || reducedMotion()) {
      motion.current?.cancel();
      previous.current = undefined;
      return;
    }
    const before = previous.current;
    const start = motion.current?.playState === 'running' ? node.offsetHeight : before?.height;
    motion.current?.cancel();
    const height = node.offsetHeight;
    const chips = Array.from(node.querySelectorAll<HTMLElement>('.library-filter-picked'));
    previous.current = {
      width: node.offsetWidth, height,
      left: new Map(chips.map(chip => [chip, chip.offsetLeft])),
      top: new Map(chips.map(chip => [chip, chip.offsetTop])),
    };
    // Для соседних вкладок запоминаем размеры, чтобы первое изменение после свайпа тоже было плавным.
    if (!before || start === undefined || before.width !== node.offsetWidth || node.closest('[inert]')) return;
    flip(chips, before.left, 'x');
    flip(chips, before.top, 'y');
    if (start !== height) {
      motion.current = node.animate([{ height: start + 'px' }, { height: height + 'px' }],
        { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }, [key]);
  return box;
}

export function QuickFilters({ catalog, scope, view, tokens, expanded, onExpand }: QuickProps) {
  const panel = useId();
  const box = useFilterMotion([expanded, ...tokens.map(token => token.key)].join('|'));
  const facet = catalog.facets.find((f) => f.id === expanded);
  const counts = facet && facetCounts(catalog, view, scope)[facet.id];

  return (
    <div className="library-filter-tools" ref={box}>
      {tokens.length > 0 && (
        <div className="library-picked" role="group" aria-label="Выбранные фильтры">
          {tokens.map((token) => (
            <span className="library-filter-picked" key={token.key}>
              <Button aria-expanded={expanded === token.facet} aria-label={`${token.group} — ${token.label}`}
                aria-controls={expanded === token.facet ? panel : undefined}
                onClick={() => onExpand(expanded === token.facet ? null : token.facet)}>
                {token.label}
              </Button>
              <Button aria-label={`Убрать фильтр: ${token.group} — ${token.label}`} onClick={() => {
                if (expanded === token.facet) onExpand(null);
                token.onRemove();
              }}>
                <IconClose aria-hidden="true" />
              </Button>
            </span>
          ))}
        </div>
      )}
      {facet && (
        <div className="library-filter-options filter-group__chips" key={facet.id} id={panel} role="group" aria-label={facet.label}>
          {facet.options.map((option) => {
            const active = !!view.filters[facet.id]?.includes(option.id);
            const count = counts?.[option.id] ?? 0;
            return (
              <Chip key={option.id} active={active} count={count} showZero disabled={!active && !count}
                onClick={() => {
                  toggleOption(catalog.kind, facet.id, option.id);
                  if (active && view.filters[facet.id].length === 1) onExpand(null);
                }}>
                {option.label}
              </Chip>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RowProps {
  item: LibraryItem;
  note: string;
  search?: SearchResult | null;
  favorite: boolean;
  onFavorite: () => void;
  onOpen: (origin: HTMLElement) => void;
  selection?: { selected: boolean; select: () => void };
}

export function LibrarySearchRow({ item, note, search, favorite, onFavorite, onOpen, selection }: RowProps) {
  const { handlers, swallow } = useLongPress(selection?.select);
  return (
    <div className="library-match" data-row={item.id} data-selected={selection?.selected || undefined}>
      <Button className="hub-row" {...handlers} aria-pressed={selection?.selected}
        onClick={(event) => {
          if (!swallow(event)) onOpen(event.currentTarget);
        }}>
        <img className="hub-picture" src={materialAvatar(item)} alt="" draggable={false} />
        <span className="hub-caption">
          <strong><Highlight text={item.title} words={search?.words} /></strong>
          <span className="library-match__note"><Highlight text={note} words={search?.words} /></span>
        </span>
      </Button>
      <FavoriteButton title={item.title} favorite={favorite} onToggle={onFavorite} />
    </div>
  );
}

export function SearchNotice({ search }: { search?: SearchResult | null }) {
  if (!search?.fixes.length && !search?.partial) return null;
  return (
    <div className="library-search-notice" role="status">
      {search.fixes.map(({ from, to }) => `Показано для «${to}» вместо «${from}»`).join('. ')}
      {search.partial && <div>Совпала часть слов запроса</div>}
    </div>
  );
}
