const K_THEME = 'seans-theme';
const K_IMAGE = 'seans-bg-image';
const K_BLUR = 'seans-blur';
/** Список загруженных фонов (JSON: [{id, data}]) и id выбранного */
const K_LIST = 'seans-bg-list';
const MAX_SAVED = 8;
const MAX_SIDE = 1600;

const DEFAULT_BLUR = 60;

const root = () => document.documentElement;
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
  // Верхняя полоса браузера следует палитре приложения при любых обоях.
  const bar = getComputedStyle(root()).getPropertyValue('--bg-raised').trim();
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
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
  root().style.setProperty('--user-bg', `url("${dataUrl}")`);
  root().dataset.bg = 'custom';
}

interface SavedBackground {
  id: string;
  data: string;
}

/** Загруженные фоны: новые первыми. Прежний одиночный фон (seans-bg-image) входит в список при первом чтении */
function savedBackgrounds(): SavedBackground[] {
  let list: SavedBackground[] = [];
  try {
    const parsed = JSON.parse(get(K_LIST) ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((b) => b && typeof b.id === 'string' && typeof b.data === 'string');
  } catch {
    list = [];
  }
  return list;
}

export function getBackgrounds(): SavedBackground[] {
  const list = savedBackgrounds();
  const current = get(K_IMAGE);
  return current && !list.some(b => b.data === current)
    ? [{ id: 'legacy', data: current }, ...list]
    : list;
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
export function selectBackground(id: string) {
  const found = getBackgrounds().find((b) => b.id === id);
  if (!found) return;
  set(K_IMAGE, found.data);
  show(found.data);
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
    return true;
  } catch {
    return false;
  }
}

/** Возвращает фон приложения по умолчанию (картинка рассвета); загруженные фоны остаются в списке */
export function resetBackground() {
  set(K_IMAGE, null);
  root().style.removeProperty('--user-bg');
  root().dataset.bg = '1';
}

/** Запуск: применяет сохранённые настройки темы и фона */
export function initAppearance() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (theme === 'system') applyTheme(theme);
  });
  window.addEventListener('storage', event => {
    if (event.key === K_THEME || event.key === null) applyTheme(get(K_THEME));
  });
  root().dataset.bg = '1';
  root().style.setProperty('--bg-blur', `${getBlur()}px`);
  // Старый выбор фона больше не влияет на запуск. Сохранённые изображения остаются в галерее.
  set('seans-bg-color', null);
  set('seans-bg-default-2', null);
  const image = get(K_IMAGE);
  if (image) {
    // Переносим одиночный фон в галерею до первой смены обоев.
    if (!savedBackgrounds().some(b => b.data === image)) saveList(getBackgrounds());
    show(image);
  }
  applyTheme(get(K_THEME));
}
