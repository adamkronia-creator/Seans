export interface TaskVariantPrompt {
  title: string;
  description: string;
  example: string;
  edited?: Partial<Record<'title' | 'description' | 'example', true>>;
}

export interface TaskVariantBlock extends TaskVariantPrompt {
  id: string;
  kind: 'original' | 'info' | 'text' | 'scale';
  low?: string;
  high?: string;
  groups?: TaskVariantPrompt[];
}

export interface TaskVariantDraft {
  baseId: string;
  title: string;
  cardDescription: string;
  description: string;
  goal: string;
  rules: string;
  rulesEdited?: boolean;
  blocks: TaskVariantBlock[];
}

export interface TaskVariant extends TaskVariantDraft {
  id: string;
  createdAt: number;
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

export const getTaskVariants = () => variants;
export const getTaskVariant = (id: string) => variants.find((variant) => variant.id === id);
export function subscribeTaskVariants(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next: TaskVariant[]) {
  variants = next;
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) publish(readVariants());
  });
}

export function saveTaskVariant(draft: TaskVariantDraft): TaskVariant {
  const variant = { ...draft, id: `variant-${crypto.randomUUID()}`, createdAt: Date.now() };
  localStorage.setItem(STORAGE_PREFIX + variant.id, JSON.stringify(variant));
  publish(readVariants());
  return variant;
}
