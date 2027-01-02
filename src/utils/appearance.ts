const K_COLOR = 'seans-bg-color';
const K_IMAGE = 'seans-bg-image';
const K_BLUR = 'seans-blur';
/** Список загруженных фонов (JSON: [{id, data}]) и id выбранного */
const K_LIST = 'seans-bg-list';
const MAX_SAVED = 8;
const MAX_SIDE = 1600;

const DEFAULT_BLUR = 60;

const root = () => document.documentElement;
export const hasWallpaper = () => root().hasAttribute('data-wallpaper');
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

/** Обои меняют только фоновый слой. Сохраняем старое одиночное фото до снятия. */
export function resetBackground() {
  if (get(K_IMAGE)) saveList(getBackgrounds());
  set(K_COLOR, null);
  set(K_IMAGE, null);
  root().style.removeProperty('--user-bg');
  delete root().dataset.wallpaper;
}

export function selectDawn() {
  resetBackground();
  set(K_COLOR, 'dawn');
  root().dataset.wallpaper = 'dawn';
}

export function setBlur(px: number) {
  const v = Math.max(0, Math.min(60, Math.round(px)));
  set(K_BLUR, String(v));
  root().style.setProperty('--bg-blur', `${v}px`);
}

function show(dataUrl: string) {
  set(K_COLOR, null);
  root().style.setProperty('--user-bg', `url("${dataUrl}")`);
  root().dataset.wallpaper = 'custom';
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
  if (gone && gone.data === get(K_IMAGE)) resetBackground();
  saveList(list.filter((b) => b.id !== id));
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

/** Старые настройки не должны выбирать другой вариант интерфейса. */
export function initAppearance() {
  root().style.setProperty('--bg-blur', `${getBlur()}px`);
  const image = get(K_IMAGE);
  if (get(K_COLOR) === 'dawn') root().dataset.wallpaper = 'dawn';
  else if (image && !get(K_COLOR)) show(image);
}
