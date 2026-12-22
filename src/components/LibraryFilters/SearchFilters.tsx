import { useRef, useState } from 'react';
import { useListMotion } from '../../utils/listMotion';
import { Badge } from '../Badge/Badge';
import { IconClose } from '../ChatParts/ChatIcons';
import Restart from '../../assets/icons/solar/restart.svg?react';
import { useTabAction } from '../TabBar/useTabAction';
import { plural } from '../../data/taskValues';
import type { FilterToken } from './ResultsBar';
import { NONE } from '../../data/libraryMeta';
import type { Catalog } from '../../data/libraryQuery';
import { toggleOption } from '../../data/libraryView';

interface FilterDockProps {
  id?: string;
  total: number;
  noun: [string, string, string];
  canReset: boolean;
  onReset: () => void;
  onShow: () => void;
  onFilter: () => void;
  onDone?: () => void;
  onLeave: () => void;
}

export function FilterDock({ id, total, noun, canReset, onReset, onShow, onFilter, onDone, onLeave }: FilterDockProps) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({
    icon: onDone ? 'done' : 'filter',
    label: onDone ? 'Готово' : id ? 'Закрыть фильтры' : 'Фильтры', host, disabled: false,
    onClick: onDone ?? onFilter, onLeave,
  });
  return (
    <div id={id} ref={setHost} className="action-dock filter-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" disabled={!canReset} onClick={onReset}>
          <Restart aria-hidden="true" />Сбросить
        </button>
        <button type="button" aria-label={`Показать ${total} ${plural(total, noun)}`} disabled={!total} onClick={onShow}>
          Показать <Badge count={total} showZero />
        </button>
      </div>
    </div>
  );
}

interface SearchFiltersProps {
  catalog: Catalog;
  matches: string[];
  tokens: FilterToken[];
}

export function SearchFilters({ catalog, matches, tokens }: SearchFiltersProps) {
  const options = useRef<HTMLDivElement>(null);
  useListMotion(options, { enter: false, leave: true });
  const times = catalog.facets.find((f) => f.id === 'time')?.options;
  return (
    <div className="hub-filters">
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

// Обложка темы остаётся одной и той же при перестановке заданий.
const topicCovers: Record<string, string> = {
  anxiety: 'worry', mood: 'activation', guilt: 'pie', thoughts: 'smer',
  values: 'choice', selfcompassion: 'self-compassion', communication: 'assertive-no',
};

export function SearchTopics({ catalog, onAll }: { catalog: Catalog; onAll?: () => void }) {
  const domains = catalog.facets.find((f) => f.id === 'domain');
  if (!domains) return null;
  return (
    <>
      {onAll ? (
        <div className="hub-heading">
          <h2>Темы</h2>
          <button type="button" className="hub-clear" aria-label="Все темы" onClick={onAll}>Все</button>
        </div>
      ) : <h2 className="hub-heading">Темы</h2>}
      <div className="hub-strip hub-topics" role="group" aria-label="Темы" data-hscroll>
        {domains.options.filter((option) => option.id !== NONE).map((option) => {
          const group = catalog.entries.filter((entry) => entry.d.facets.domain?.includes(option.id));
          const item = (onAll && catalog.byId.get(topicCovers[option.id])?.item) || (group.find((entry) => entry.d.facets.domain.length === 1) ?? group[0])?.item;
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
