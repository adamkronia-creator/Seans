import { useSyncExternalStore } from 'react';
import type { FolderScope } from './folders';
import type { SortId } from './libraryQuery';

export type CatalogLayout = 'cards' | 'list' | 'tiles' | 'feed';
export const sortLabels: Record<SortId, string> = {
  auto: 'По умолчанию', alpha: 'По алфавиту', short: 'Сначала короткие', long: 'Сначала длинные', favorite: 'Сначала избранное',
};

export interface SectionSettings {
  size: number;
  layout: CatalogLayout;
  sort: SortId;
  descriptions: boolean;
  previews: boolean;
  unreadFirst: boolean;
}

export const defaults: SectionSettings = {
  size: 16, layout: 'cards', sort: 'auto', descriptions: true, previews: true, unreadFirst: false,
};
export const minSize = 14;
export const maxSize = 22;
const key = (scope: FolderScope) => 'seans-settings-' + scope;

function read(scope: FolderScope): SectionSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(key(scope)) ?? 'null');
    if (!saved) return defaults;
    return {
      size: Number.isInteger(saved.size) && saved.size >= minSize && saved.size <= maxSize ? saved.size : defaults.size,
      layout: ['cards', 'list', 'tiles', 'feed'].includes(saved.layout) ? saved.layout : defaults.layout,
      sort: typeof saved.sort === 'string' && Object.prototype.hasOwnProperty.call(sortLabels, saved.sort) ? saved.sort : defaults.sort,
      descriptions: saved.descriptions !== false,
      previews: saved.previews !== false,
      unreadFirst: saved.unreadFirst === true,
    };
  } catch { return defaults; }
}

const settings = { tests: read('tests'), tasks: read('tasks'), chats: read('chats') };
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSectionSettings(scope: FolderScope) {
  return useSyncExternalStore(subscribe, () => settings[scope]);
}

// Размер нужен и на прямых ссылках на бланки, результаты и переписку.
function applySize(scope: FolderScope) {
  const root = document.documentElement;
  const delta = settings[scope].size - defaults.size;
  root.toggleAttribute('data-size-' + scope, delta !== 0);
  root.style.setProperty('--size-delta-' + scope, delta + 'px');
}

export function initSectionSettings() {
  const scopes = Object.keys(settings) as FolderScope[];
  scopes.forEach(applySize);
  window.addEventListener('storage', event => {
    for (const scope of scopes) {
      if (event.key !== null && event.key !== key(scope)) continue;
      settings[scope] = read(scope);
      applySize(scope);
      listeners.forEach(listener => listener());
    }
  });
}

export function updateSectionSettings(scope: FolderScope, changes: Partial<SectionSettings>) {
  const next = { ...settings[scope], ...changes };
  settings[scope] = next;
  try { localStorage.setItem(key(scope), JSON.stringify(next)); }
  catch { /* Без доступа к хранилищу настройки действуют до перезагрузки. */ }
  applySize(scope);
  listeners.forEach(listener => listener());
}
