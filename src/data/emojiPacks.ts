import { useSyncExternalStore } from 'react';
import { tones } from './emojiVariants';
import { isSingleEmoji, type EmojiPackId } from './customEmoji';

export const packOrder: readonly EmojiPackId[] = ['session', 'clovlets', 'psychoanalysis', 'cbt'];

interface PackSettings {
  emoji: EmojiPackId[];
  favorites: string[];
  tone: string;
  animate: boolean;
}

const key = 'seans-emoji-packs';
function read(): PackSettings {
  let data: Partial<PackSettings> & { catalog?: EmojiPackId[] } = {};
  try { data = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { /* приватный режим */ }
  const enabled = Array.isArray(data.emoji) ? data.emoji : packOrder;
  const catalog = Array.isArray(data.catalog) ? data.catalog : packOrder;
  const favorites = Array.isArray(data.favorites)
    ? [...new Set(data.favorites.filter(value => typeof value === 'string' && isSingleEmoji(value)))] : [];
  return {
    animate: data.animate !== false,
    tone: data.tone && tones.includes(data.tone) ? data.tone : '',
    emoji: packOrder.filter(id => !catalog.includes(id) || enabled.includes(id)),
    favorites,
  };
}

let settings = read();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function usePacks() {
  return useSyncExternalStore(subscribe, () => settings);
}
function apply() {
  listeners.forEach(fn => fn());
}
export function initPacks() {
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      settings = read();
      apply();
    }
  });
}
export function updatePacks(patch: Partial<PackSettings>) {
  settings = { ...settings, ...patch };
  try { localStorage.setItem(key, JSON.stringify({ ...settings, catalog: packOrder })); } catch { /* до перезагрузки */ }
  apply();
}
