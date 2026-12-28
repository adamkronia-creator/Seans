import { colorPixels } from './color';
import dawn from '../assets/bg-default.webp';

const K_THEME = 'seans-theme';
const K_COLOR = 'seans-bg-color';
const K_IMAGE = 'seans-bg-image';
const K_BLUR = 'seans-blur';
/** Отметка: настройки фона сброшены под новый фон по умолчанию */
const K_RESET = 'seans-bg-default-2';
/** Список загруженных фонов (JSON: [{id, data}]) и id выбранного */
const K_LIST = 'seans-bg-list';
const MAX_SAVED = 8;
const MAX_SIDE = 1600;

const DEFAULT_BLUR = 60;

const root = () => document.documentElement;
export const isWhiteBackground = () => root().dataset.bg === 'white';
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* хранилище недоступно: настройка действует до перезагрузки */
  }
};

export const getBlur = () => {
  const v = get(K_BLUR);
  return v !== null && /^\d{1,2}$/.test(v) ? Math.min(60, Number(v)) : DEFAULT_BLUR;
};
function applyPlainBackground() {
  if (get(K_IMAGE)) saveList(getBackgrounds());
  set(K_COLOR, 'white');
  set(K_IMAGE, null);
  root().style.removeProperty('--user-bg');
  root().dataset.bg = 'white';
}

export function selectWhiteBackground() {
  applyPlainBackground();
  void syncChrome(++backgroundRevision);
}

async function imageTopRGB() {
  const img = new Image();
  img.src = get(K_IMAGE) ?? dawn;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  // Средний цвет верхних 6% картинки: сжатие в один пиксель усредняет
  ctx.drawImage(img, 0, 0, img.naturalWidth, Math.max(1, img.naturalHeight * 0.06), 0, 0, 1, 1);
  return ctx.getImageData(0, 0, 1, 1).data;
}

/** Цвет верха приложения: полоса фона у верхнего края (среднее), поверх неё стекло шапки. Нужен, чтобы строка браузера слилась с приложением */
async function topColor(): Promise<string | null> {
  const [r, g, b] = await imageTopRGB();
  // Стекло шапки (rgb(... / альфа)) ложится поверх фона
  // Слой экрана появляется чуть позже запуска: ждём его (до двух секунд)
  let layer = document.querySelector('[data-pm]');
  for (let i = 0; !layer && i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    layer = document.querySelector('[data-pm]');
  }
  if (!layer) return null;
  const [red, green, blue, opacity] = colorPixels('var(--glass-fill-header)', layer);
  const alpha = opacity / 255;
  const mix = (back: number, front: number) => Math.round((back * 0.4 + 255 * 0.6) * (1 - alpha) + front * alpha);
  return '#' + [mix(r, red), mix(g, green), mix(b, blue)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

async function syncChrome(revision: number) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (root().dataset.ink === 'light') {
    meta?.setAttribute('content', '#101927');
    return;
  }
  meta?.setAttribute('content', '#FFFFFF');
  if (isWhiteBackground()) return;
  try {
    const color = await topColor();
    if (color && revision === backgroundRevision) meta?.setAttribute('content', color);
  } catch {
    // Картинку не прочитать: остаётся цвет по умолчанию
  }
}

let backgroundRevision = 0;

export type Theme = 'light' | 'night' | 'system';
let theme: Theme = 'light';
export const getTheme = () => theme;
const listeners = new Set<() => void>();
export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function applyTheme(mode: string | null) {
  theme = mode === 'system' || mode === 'night' ? mode : 'light';
  const night = theme === 'night' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  // data-ink обозначает цвет текста. При смене темы сохраняем обои и вариант вёрстки.
  root().dataset.ink = night ? 'light' : 'dark';
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', night ? 'only dark' : 'only light');
  void syncChrome(++backgroundRevision);
  listeners.forEach(listener => listener());
}

export function selectTheme(mode: Theme) {
  set(K_THEME, mode);
  applyTheme(mode);
}

export function setBlur(px: number) {
  const v = Math.max(0, Math.min(60, Math.round(px)));
  set(K_BLUR, String(v));
  root().style.setProperty('--bg-blur', `${v}px`);
}

function show(dataUrl: string) {
  set(K_COLOR, null);
  root().style.setProperty('--user-bg', `url("${dataUrl}")`);
  root().dataset.bg = 'custom';
}

interface SavedBackground {
  id: string;
  data: string;
}

/** Загруженные фоны: новые первыми. Прежний одиночный фон (seans-bg-image) входит в список при первом чтении */
export function getBackgrounds(): SavedBackground[] {
  let list: SavedBackground[] = [];
  try {
    const parsed = JSON.parse(get(K_LIST) ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((b) => b && typeof b.id === 'string' && typeof b.data === 'string');
  } catch {
    list = [];
  }
  const current = get(K_IMAGE);
  if (current && !list.some((b) => b.data === current)) list = [{ id: `b${Date.now()}`, data: current }, ...list];
  return list;
}

function saveList(list: SavedBackground[]) {
  // Не влезло в хранилище — убираем самые старые, пока не поместится
  const next = list.slice(0, MAX_SAVED);
  for (;;) {
    try {
      localStorage.setItem(K_LIST, JSON.stringify(next));
      return next;
    } catch {
      if (next.length <= 1) return next;
      next.pop();
    }
  }
}

/** id выбранного загруженного фона; null — фон по умолчанию */
export function currentBackgroundId(): string | null {
  const current = get(K_IMAGE);
  return current ? (getBackgrounds().find((b) => b.data === current)?.id ?? null) : null;
}

/** Выбрать загруженный фон по id */
export async function selectBackground(id: string) {
  const found = getBackgrounds().find((b) => b.id === id);
  if (!found) return;
  set(K_IMAGE, found.data);
  show(found.data);
  void syncChrome(++backgroundRevision);
}

/** Удалить загруженный фон; если он был выбран, возвращается фон по умолчанию */
export function removeBackground(id: string) {
  const list = getBackgrounds();
  const gone = list.find((b) => b.id === id);
  saveList(list.filter((b) => b.id !== id));
  if (gone && gone.data === get(K_IMAGE)) resetBackground();
}

/** Читает файл, уменьшает, запоминает в списке и включает как фон; false, если это не картинка */
export async function setBackgroundFromFile(file: File): Promise<boolean> {
  if (!file.type.startsWith('image/')) return false;
  try {
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.85);
    saveList([{ id: `b${Date.now()}`, data }, ...getBackgrounds()]);
    set(K_IMAGE, data);
    show(data);
    void syncChrome(++backgroundRevision);
    return true;
  } catch {
    return false;
  }
}

/** Возвращает фон приложения по умолчанию (картинка рассвета); загруженные фоны остаются в списке */
export function resetBackground() {
  set(K_COLOR, null);
  set(K_IMAGE, null);
  root().style.removeProperty('--user-bg');
  root().dataset.bg = '1';
  void syncChrome(++backgroundRevision);
}

/** Запуск: применяет сохранённые настройки темы и фона */
export function initAppearance() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (theme === 'system') applyTheme(theme);
  });
  window.addEventListener('storage', event => {
    if (event.key === K_THEME || event.key === null) applyTheme(get(K_THEME));
  });
  // Фон по умолчанию сменился (портрет, размытие 60): один раз сбрасываем прежние локальные настройки; список своих фонов остаётся
  if (get(K_RESET) !== '1') {
    set(K_IMAGE, null);
    set(K_BLUR, null);
    set(K_RESET, '1');
  }
  root().dataset.bg = '1';
  root().style.setProperty('--bg-blur', `${getBlur()}px`);
  if (get(K_COLOR)) {
    applyPlainBackground();
  } else {
    const image = get(K_IMAGE);
    if (image) show(image);
  }
  applyTheme(get(K_THEME));
}
