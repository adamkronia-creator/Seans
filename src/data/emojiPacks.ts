import { useSyncExternalStore } from 'react';
import { stickerPacks, stickers, type StickerPackId } from './stickers';

export const emojiPacks = {
  care: { title: 'Поддержка', tab: '🫶', emojis: '🫶 🤗 💛 🫂 🤝 🥰 💌 🕊️ 💖 🌷 🙏 🌈 😊 💪 ❤️‍🩹 ✨'.split(' ') },
  calm: { title: 'Время для себя', tab: '🌿', emojis: '🌿 🍵 🧘 🫧 🕯️ 🌙 🌊 🪷 ☀️ 🌱 📚 🎧 🛁 🏡 💤 ☁️'.split(' ') },
  work: { title: 'Планы и дела', tab: '📌', emojis: '📌 🗓️ ✍️ ✅ 💡 📎 📂 🎯 📝 ⏳ 📊 🔔 💬 📣 🚀 🏁'.split(' ') },
};
export type EmojiPackId = keyof typeof emojiPacks;
export const styles = { twemoji: 'Twemoji', openmoji: 'OpenMoji' };
export type Style = keyof typeof styles;
export interface PackSettings {
  style: Style | 'system';
  fonts: Style[];
  emoji: EmojiPackId[];
  sticker: StickerPackId[];
  animated: boolean;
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
  const fonts = list(data.fonts, styles);
  return {
    style: data.style && data.style !== 'system' && fonts.includes(data.style) ? data.style : 'system',
    fonts, emoji: list(data.emoji, emojiPacks), sticker: list(data.sticker, stickerPacks, ['clovlets']),
    animated: data.animated !== false, recent: known(data.recent).slice(0, 16), favorites: known(data.favorites),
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
export function useStickerAnimation() {
  return useSyncExternalStore(subscribe, () => settings.animated);
}
function apply() {
  if (typeof document !== 'undefined') document.documentElement.dataset.emojiStyle = settings.style;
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

export async function activateStyle(style: Style) {
  if (document.fonts) {
    const faces = await document.fonts.load('28px "Seans ' + styles[style] + '"', '😊');
    if (!faces.length) throw Error('Нет шрифта');
  }
  updatePacks({ style, fonts: [...new Set([...settings.fonts, style])] });
}
