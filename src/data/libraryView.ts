import { useSyncExternalStore } from 'react';
import type { Kind } from './libraryMeta';
import { EMPTY_FILTERS, type Filters } from './libraryQuery';

/** Запрос и фильтры сохраняются при возврате из карточки до перезагрузки приложения. */
interface ViewState {
  query: string;
  filters: Filters;
}

let states: Record<Kind, ViewState> = {
  test: { query: '', filters: EMPTY_FILTERS },
  task: { query: '', filters: EMPTY_FILTERS },
};
const listeners = new Set<() => void>();

function update(kind: Kind, patch: Partial<ViewState>) {
  states = { ...states, [kind]: { ...states[kind], ...patch } };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useLibraryView = (kind: Kind): ViewState => useSyncExternalStore(subscribe, () => states[kind]);

export const readLibraryView = (kind: Kind): ViewState => states[kind];

// ——— Запрос ———

export const setQuery = (kind: Kind, query: string) => update(kind, { query });

// ——— Фильтры ———

export const setFilters = (kind: Kind, filters: Filters) => update(kind, { filters });
export const clearFilters = (kind: Kind) => update(kind, { filters: EMPTY_FILTERS });

/** Выбрать или снять один пункт фильтра */
export function toggleOption(kind: Kind, facet: string, option: string) {
  const current = states[kind].filters[facet] ?? [];
  const next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
  const filters = { ...states[kind].filters, [facet]: next };
  if (!next.length) delete filters[facet];
  update(kind, { filters });
}
