import { useRef } from 'react';
import { useListMotion } from '../../utils/listMotion';
import { Badge } from '../Badge/Badge';
import { IconClose } from '../ChatParts/ChatIcons';
import { IconSliders } from './FilterIcons';
import type { FilterToken } from './ResultsBar';
import { NONE } from '../../data/libraryMeta';
import type { Catalog } from '../../data/libraryQuery';
import { toggleOption } from '../../data/libraryView';

interface SearchFiltersProps {
  catalog: Catalog;
  matches: string[];
  tokens: FilterToken[];
  onOpen: () => void;
}

export function SearchFilters({ catalog, matches, tokens, onOpen }: SearchFiltersProps) {
  const options = useRef<HTMLDivElement>(null);
  useListMotion(options, { axis: 'x', enter: false, leave: true });
  const times = catalog.facets.find((f) => f.id === 'time')?.options;
  return (
    <div className="hub-filters hub-strip" data-hscroll>
      <button className="hub-filter-open" type="button" aria-haspopup="dialog" onClick={onOpen}>
        <IconSliders aria-hidden="true" />Фильтры
        <Badge variant="inverse" count={tokens.length} />
      </button>
      <div ref={options} className="hub-options" role="group"
        aria-label={tokens.length ? 'Выбранные фильтры' : 'По времени'}>
        {tokens.length ? tokens.map((token) => (
          <button type="button" key={token.key} data-row={token.key} className="hub-token" onClick={token.onRemove}
            aria-label={`Убрать фильтр: ${token.group} — ${token.label}`}>
            {token.label}<IconClose aria-hidden="true" />
          </button>
        )) : times?.filter((option) => option.id !== NONE).map((option) => (
          <button key={option.id} type="button" className="hub-time"
            disabled={!matches.some((id) => catalog.byId.get(id)?.d.facets.time?.includes(option.id))}
            onClick={() => toggleOption(catalog.kind, 'time', option.id)}>
            {option.label.replace('5-15', '5–15')}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SearchTopics({ catalog }: { catalog: Catalog }) {
  const domains = catalog.facets.find((f) => f.id === 'domain');
  if (!domains) return null;
  return (
    <>
      <h2 className="hub-heading">Темы</h2>
      <div className="hub-strip hub-topics" role="group" aria-label="Темы" data-hscroll>
        {domains.options.filter((option) => option.id !== NONE).map((option) => {
          const group = catalog.entries.filter((entry) => entry.d.facets.domain?.includes(option.id));
          const item = (group.find((entry) => entry.d.facets.domain.length === 1) ?? group[0])?.item;
          if (!item) return null;
          return (
            <button type="button" className="hub-topic" key={option.id}
              onClick={() => toggleOption(catalog.kind, 'domain', option.id)}>
              <img src={item.catalogCover ?? item.icon} alt="" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
