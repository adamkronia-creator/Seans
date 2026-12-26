import { useId, useMemo, useState } from 'react';
import { LibraryFilterIcon } from './FilterIcons';
import { FilterDock } from './SearchFilters';
import { Chip } from '../Chip/Chip';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import { countFilters, facetCounts, listIds, type Catalog, type Filters, type ViewQuery } from '../../data/libraryQuery';
import '../EditSheet/EditSheet.css';
import './LibraryFilters.css';

interface FilterSheetProps {
  catalog: Catalog;
  confirmWithCheck?: boolean;
  /** Запрос и порядок; фильтры в нём — уже применённые, окно правит их копию */
  view: ViewQuery;
  /** Материалы раздела, из которого открыли окно */
  scope: string[];
  favorites: ReadonlySet<string>;
  /** «тест», «теста», «тестов» */
  noun: [string, string, string];
  onApply: (filters: Filters) => void;
  onClose: () => void;
  onLeave: () => void;
}

/**
 * Окно фильтров. У каждого пункта число материалов, которое он даст при остальных выбранных условиях и запросе;
 * пункт, который даст ноль, недоступен. Внизу сразу видно итог («Показать 3 теста»), применяется по кнопке.
 */
export function FilterSheet({ catalog, confirmWithCheck, view, scope, favorites, noun, onApply, onClose, onLeave }: FilterSheetProps) {
  useSheet(onClose);
  const dockId = useId();
  const [draft, setDraft] = useState<Filters>(view.filters);
  const counts = useMemo(() => facetCounts(catalog, { ...view, filters: draft }, scope), [catalog, view, draft, scope]);
  const total = useMemo(() => listIds(catalog, { ...view, filters: draft }, scope, favorites).ids.length, [catalog, view, draft, scope, favorites]);

  const apply = () => {
    onApply(draft);
    onClose();
  };

  const toggle = (facet: string, option: string) =>
    setDraft((d) => {
      const current = d[facet] ?? [];
      const next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
      const out = { ...d, [facet]: next };
      if (!next.length) delete out[facet];
      return out;
    });

  return (
    <SheetOverlay onClose={onClose} keyboardOverlay={confirmWithCheck}>
      <div className="sheet filter-sheet" data-library-filters={confirmWithCheck ? '' : undefined} aria-owns={dockId} role="dialog" aria-modal="true" aria-label="Фильтры">
        <div className="sheet__body">
          {catalog.facets.map((facet) => (
            <section key={facet.id} className="sheet__card filter-group" aria-label={facet.label}>
              <h2 className="filter-group__title">
                {confirmWithCheck && <LibraryFilterIcon kind={catalog.kind} facet={facet.id} />}
                {facet.label}:
              </h2>
              <div className="filter-group__chips">
                {facet.options.map((option) => {
                  const on = (draft[facet.id] ?? []).includes(option.id);
                  const count = counts[facet.id]?.[option.id] ?? 0;
                  return (
                    <Chip key={option.id} active={on} count={count} showZero={confirmWithCheck} ariaLabel={`${option.label}: ${count}`} disabled={!on && count === 0} onClick={() => toggle(facet.id, option.id)}>
                      {option.label}
                    </Chip>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
      <FilterDock id={dockId} total={total} noun={noun} canReset={countFilters(draft) > 0}
        onReset={() => setDraft({})} onFilter={onClose} onLeave={onLeave}
        onShow={apply} onDone={confirmWithCheck ? (draft === view.filters ? onClose : apply) : undefined}
      />
    </SheetOverlay>
  );
}
