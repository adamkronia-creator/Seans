import { useSyncExternalStore } from 'react';

export interface TaskVariantPrompt {
  title: string;
  description: string;
  example: string;
  edited?: Partial<Record<'title' | 'description' | 'example', true>>;
  sourceIndex?: number;
  copyId?: string;
  repeatAnswers?: boolean;
  /** Подписи выбранных ответов в сохранённых прохождениях прежних вариантов. */
  answers?: string[];
}

export const hasRepeatAnswers = (prompt: TaskVariantPrompt): boolean => prompt.repeatAnswers ?? Boolean(prompt.answers?.length);

export interface TaskVariantBlock extends TaskVariantPrompt {
  id: string;
  kind: 'original' | 'info' | 'text' | 'scale' | 'rules' | 'comment' | 'state' | 'mood';
  sourceId?: string;
  min?: 1;
  low?: string;
  high?: string;
  groups?: TaskVariantPrompt[];
}

export interface TaskVariantSettings {
  completionText?: string;
  form?: string;
  examples?: boolean;
  singlePage?: boolean;
  comment?: boolean;
  state?: boolean;
  schedule?: { permanent: boolean; limit: number; days: number };
}

export interface TaskVariantDraft {
  structureVersion?: 2;
  baseId: string;
  title: string;
  cardDescription: string;
  description: string;
  goal: string;
  rules: string;
  rulesEdited?: boolean;
  ordered?: boolean;
  duration?: string;
  age?: string;
  settings?: TaskVariantSettings;
  blocks: TaskVariantBlock[];
}

export interface TaskVariant extends TaskVariantDraft {
  id: string;
  createdAt: number;
  revision?: string;
  deleted?: boolean;
}

const STORAGE_PREFIX = 'seans-task-variant:';
const listeners = new Set<() => void>();

function readVariants(): TaskVariant[] {
  try {
    const saved: TaskVariant[] = [];
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(STORAGE_PREFIX)) continue;
      try {
        const variant: TaskVariant | null = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (variant && key === STORAGE_PREFIX + variant.id && Array.isArray(variant.blocks)) saved.push(variant);
      } catch {
        // A malformed entry should not hide the rest of the library.
      }
    }
    return saved.sort((first, second) => first.createdAt - second.createdAt);
  } catch {
    return [];
  }
}

let variants = readVariants();

const getTaskVariants = () => variants;
export const getTaskVariant = (id: string) => variants.find((variant) => variant.id === id);
function subscribeTaskVariants(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useTaskVariants = () => useSyncExternalStore(subscribeTaskVariants, getTaskVariants, getTaskVariants);

function publish(next: TaskVariant[]) {
  variants = next;
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) publish(readVariants());
  });
}

export function saveTaskVariant(draft: TaskVariantDraft, variantId?: string): TaskVariant {
  const saved = variantId ? getTaskVariant(variantId) : undefined;
  if (variantId && (!saved || saved.deleted)) throw new Error('Вариант задания не найден');
  const variant = {
    ...draft,
    id: saved?.id ?? `variant-${crypto.randomUUID()}`,
    createdAt: saved?.createdAt ?? Date.now(),
    revision: crypto.randomUUID(),
    baseId: saved?.baseId ?? draft.baseId,
  };
  localStorage.setItem(STORAGE_PREFIX + variant.id, JSON.stringify(variant));
  publish(readVariants());
  return variant;
}

export function removeTaskVariant(variant: TaskVariant) {
  const saved = getTaskVariant(variant.id);
  if (!saved || saved.deleted) return;
  const removed = { ...saved, deleted: true };
  // Сохраняем бланк для уже выданных назначений и результатов.
  localStorage.setItem(STORAGE_PREFIX + variant.id, JSON.stringify(removed));
  publish(readVariants());
}

export function saveSharedTaskVariant(draft: TaskVariantDraft, id: string, revision: string): TaskVariant {
  const variant = { ...draft, id, revision, createdAt: Date.now() };
  localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(variant));
  publish(readVariants());
  return variant;
}
