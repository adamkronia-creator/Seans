import { useSyncExternalStore } from 'react';

export type CaseKind = 'notes' | 'info';
export type StandardTab = 'messages' | 'tests' | 'tasks' | CaseKind | 'library';
export type SectionId = StandardTab | `extra-${string}`;
export const DEFAULT_TABS: StandardTab[] = ['messages', 'tests', 'tasks', 'notes', 'info', 'library'];
export const ALWAYS_SHOWN = 'messages';
export const NOTE_LINES = [1, 2, 3, 5, 'full'] as const;
export interface TabOptions {
  kind: StandardTab;
  name?: string;
  previews?: boolean;
  dates?: boolean;
  icons?: boolean;
  tags?: boolean;
  collections?: boolean;
  lines?: typeof NOTE_LINES[number];
  privacy?: 'private' | 'shared';
}
interface TabsState {
  order: SectionId[];
  hidden: SectionId[];
  options: Partial<Record<SectionId, TabOptions>>;
}

const KEY = 'seans.chatTabs';
const key = (chatId: string) => KEY + ':' + chatId;
const cache = new Map<string, TabsState>();
const listeners = new Set<() => void>();

function load(chatId: string): TabsState {
  try {
    // Старые общие настройки становятся исходными для каждого чата.
    const raw = JSON.parse(localStorage.getItem(key(chatId)) ?? localStorage.getItem(KEY) ?? '{}');
    const options: TabsState['options'] = {};
    for (const id of Object.keys(raw.options ?? {}) as SectionId[]) {
      const o = raw.options[id];
      if (!o || !DEFAULT_TABS.includes(o.kind)) continue;
      if (id.startsWith('extra-') ? !['notes', 'info'].includes(o.kind) : o.kind !== id) continue;
      options[id] = {
        kind: o.kind, name: typeof o.name === 'string' ? o.name : undefined,
        dates: o.dates !== false, previews: o.previews !== false,
        icons: o.icons !== false, tags: o.tags !== false, collections: o.collections !== false,
        lines: NOTE_LINES.includes(o.lines) ? o.lines : 2,
        privacy: o.privacy === 'shared' ? 'shared' : 'private',
      };
    }
    const known = (list: unknown): SectionId[] => Array.isArray(list)
      ? [...new Set(list.filter(id => DEFAULT_TABS.includes(id) || Object.hasOwnProperty.call(options, id)))] : [];
    const order = known(raw.order);
    return {
      options, order: [...order, ...DEFAULT_TABS.filter(id => !order.includes(id))],
      hidden: known(raw.hidden).filter(id => id !== ALWAYS_SHOWN),
    };
  } catch { return { order: DEFAULT_TABS, hidden: [], options: {} }; }
}

export function readChatTabs(chatId: string) {
  if (!cache.has(chatId)) cache.set(chatId, load(chatId));
  return cache.get(chatId)!;
}
export function tabOptions(tabs: TabsState, id: SectionId): TabOptions {
  return tabs.options[id] ?? { kind: id as StandardTab };
}
function commit(chatId: string, next: TabsState) {
  cache.set(chatId, next);
  try { localStorage.setItem(key(chatId), JSON.stringify(next)); }
  catch { /* Без хранилища настройки действуют до перезагрузки. */ }
  listeners.forEach(l => l());
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
export function useChatTabs(chatId: string) {
  return useSyncExternalStore(subscribe, () => readChatTabs(chatId));
}
export function moveChatTab(chatId: string, id: SectionId, step: -1 | 1) {
  const state = readChatTabs(chatId);
  const from = state.order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= state.order.length) return;
  const order = state.order.slice();
  [order[from], order[to]] = [order[to], order[from]];
  commit(chatId, { ...state, order });
}
export function setChatTabShown(chatId: string, id: SectionId, shown: boolean) {
  if (id === ALWAYS_SHOWN) return;
  const state = readChatTabs(chatId);
  const hidden = state.hidden.filter(x => x !== id);
  if (!shown) hidden.push(id);
  commit(chatId, { ...state, hidden });
}
export function configureTab(chatId: string, id: SectionId, changes: Partial<Omit<TabOptions, 'kind'>>) {
  const state = readChatTabs(chatId);
  commit(chatId, { ...state, options: { ...state.options, [id]: { ...tabOptions(state, id), ...changes } } });
}
export function addChatTab(chatId: string, options: TabOptions & { kind: CaseKind }) {
  const state = readChatTabs(chatId);
  const id: SectionId = `extra-${Date.now()}-${state.order.length}`;
  commit(chatId, { ...state, order: [...state.order, id], options: { ...state.options, [id]: options } });
  return id;
}
