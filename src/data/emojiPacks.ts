import { useSyncExternalStore } from 'react';
import { stickers } from './stickers';
import { tones } from './emojiVariants';
import { emojiByStickerId, isSingleEmoji, type EmojiPackId } from './customEmoji';

export const packOrder: readonly EmojiPackId[] = ['session', 'clovlets', 'psychoanalysis'];

interface PackSettings {
  emoji: EmojiPackId[];
  recent: string[];
  favorites: string[];
  tone: string;
}

const key = 'seans-emoji-packs';
function read(): PackSettings {
  let data: Partial<PackSettings> & { sticker?: string[] } = {};
  try { data = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { /* приватный режим */ }
  // В старых настройках Clovlets можно было включить только как стикеры.
  const enabled = Array.isArray(data.emoji) ? data.emoji : packOrder;
  const legacyClovlets = Array.isArray(data.sticker) && data.sticker.includes('clovlets');
  const known = (ids?: string[]) => Array.isArray(ids) ? [...new Set(ids.filter(id => stickers.has(id)))] : [];
  // Прежние закладки хранили id стикера. Используем единое значение плитки.
  const values = Array.isArray(data.favorites) ? data.favorites.flatMap(id => {
    if (typeof id !== 'string') return [];
    const value = emojiByStickerId.get(id) ?? stickers.get(id)?.value ?? id;
    return isSingleEmoji(value) ? [value] : [];
  }) : [];
  return {
    tone: data.tone && tones.includes(data.tone) ? data.tone : '',
    emoji: packOrder.filter(id => enabled.includes(id) || (id === 'clovlets' && legacyClovlets)),
    recent: known(data.recent).slice(0, 16), favorites: [...new Set(values)],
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
  apply();
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      settings = read();
      apply();
    }
  });
}
export function updatePacks(patch: Partial<PackSettings>) {
  settings = { ...settings, ...patch };
  try { localStorage.setItem(key, JSON.stringify(settings)); } catch { /* до перезагрузки */ }
  apply();
}
