import { useSyncExternalStore } from 'react';
import { tones } from './emojiVariants';
import { emojiValue, isSingleEmoji, type EmojiPackId } from './customEmoji';

export const packOrder: readonly EmojiPackId[] = ['session', 'clovlets', 'psychoanalysis', 'cbt'];

interface PackSettings {
  emoji: EmojiPackId[];
  recent: string[];
  favorites: string[];
  tone: string;
  animate: boolean;
}

const key = 'seans-emoji-packs';
function read(): PackSettings {
  let data: Partial<PackSettings> & { sticker?: string[]; catalog?: EmojiPackId[] } = {};
  try { data = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { /* приватный режим */ }
  // В старых настройках Clovlets можно было включить только как стикеры.
  const enabled = Array.isArray(data.emoji) ? data.emoji : packOrder;
  // До появления поля catalog в настройках было три набора.
  // Подключаем новые один раз, сохраняя явный выбор для уже знакомых.
  const catalog = Array.isArray(data.catalog) ? data.catalog : ['session', 'clovlets', 'psychoanalysis'];
  const legacyClovlets = Array.isArray(data.sticker) && data.sticker.includes('clovlets');
  // Старые закладки и недавние хранили id или альтернативный код Clovlets.
  const known = (ids?: string[]) => Array.isArray(ids)
    ? [...new Set(ids.filter(id => typeof id === 'string').map(emojiValue).filter(isSingleEmoji))] : [];
  return {
    animate: data.animate !== false,
    tone: data.tone && tones.includes(data.tone) ? data.tone : '',
    emoji: packOrder.filter(id => !catalog.includes(id) || enabled.includes(id) || (id === 'clovlets' && legacyClovlets)),
    recent: known(data.recent).slice(0, 16), favorites: known(data.favorites),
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
  document.documentElement.toggleAttribute('data-static-emoji', !settings.animate);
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
  try { localStorage.setItem(key, JSON.stringify({ ...settings, catalog: packOrder })); } catch { /* до перезагрузки */ }
  apply();
}
