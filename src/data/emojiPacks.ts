import { useSyncExternalStore } from 'react';
import { stickerPacks, stickers, type StickerPackId } from './stickers';

import { clovlets } from './clovlets';

export const emojiPacks = {
  clovlets: { title: 'Clovlets', tab: '❤', emojis: [...clovlets.keys()] },
};
export type EmojiPackId = keyof typeof emojiPacks;
export interface PackSettings {
  emoji: EmojiPackId[];
  sticker: StickerPackId[];
  recent: string[];
  favorites: string[];
}

const key = 'seans-emoji-packs';
function read(): PackSettings {
  let data: Partial<PackSettings> = {};
  try { data = JSON.parse(localStorage.getItem(key) || '{}') ?? {}; } catch { /* приватный режим */ }
  function list<T extends string>(value: T[] | undefined, options: object, fallback: T[] = []): T[] {
    return Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string' &&
      Object.prototype.hasOwnProperty.call(options, id)))] : fallback;
  }
  const known = (ids?: string[]) => Array.isArray(ids) ? [...new Set(ids.filter(id => stickers.has(id)))] : [];
  return {
    emoji: list(data.emoji, emojiPacks, ['clovlets']), sticker: list(data.sticker, stickerPacks, ['clovlets']),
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
