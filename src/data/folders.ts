import { useSyncExternalStore } from 'react';
import { CATEGORIES, CHATS, type Chat } from './chats';
import { LIBRARY, TASK_CATEGORIES, TASK_LIBRARY, TEST_CATEGORIES } from './library';

/*
 * Папки: чипсы под полем поиска в «Диалогах», «Диагностике» и «Заданиях». Папка — это
 * название и выбранные в неё чаты, тесты или задания; один и тот же материал может лежать в нескольких папках.
 * Начальные папки собраны из прежних категорий. Данные только в памяти, как и остальные настройки приложения.
 */

/** Где живут папки: у каждого раздела свои */
export type FolderScope = 'chats' | 'tests' | 'tasks';

export interface Folder {
  id: string;
  name: string;
  /** Что лежит в папке: чаты, тесты или задания. Порядок показа задаёт сам раздел, а не папка */
  ids: string[];
  /** Уведомления папки выключены: число непрочитанных на её чипсе приглушено (только у чатов) */
  muted: boolean;
  /** Цвет заливки чипса и цвет его подписи; без них чипс обычный */
  color?: string;
  ink?: string;
  /** Цвет кружка со счётчиком на чипсе; без него кружок обычный */
  badge?: string;
  /** Цвет цифр задаётся независимо от фона счётчика. */
  badgeInk?: string;
}

export type FolderPaint = Pick<Folder, 'color' | 'ink' | 'badge' | 'badgeInk'>;

/** Название папки не длиннее: чипсы стоят в один ряд, а длинное название съест его целиком */
export const FOLDER_NAME_MAX = 16;
export const NEW_FOLDER_NAME = 'Новая папка';

/** И в настройках, и в диалогах показываем число непрочитанных чатов, а не сообщений. */
export function unreadInFolder(chats: readonly Chat[], folder: Folder) {
  const members = folder.id === 'all' ? null : new Set(folder.ids);
  return chats.filter(c => !c.empty && !c.archived && !c.favorites && c.unread > 0 && (!members || members.has(c.id))).length;
}

export const TEST_RECOMMENDED = [
  { name: 'Тревожность', note: 'Оценка тревожности', ids: ['itt', 'gad7'] },
  { name: 'Настроение', note: 'Оценка симптомов депрессии', ids: ['bdi', 'phq9', 'bhs'] },
  { name: 'Личность', note: 'Исследование черт личности', ids: ['smol', 'sq', 'ito', '5pfq'] },
];

export const TASK_RECOMMENDED = [
  { name: 'Диагностика', note: 'Сбор материала', ids: ['smer', 'evidence', 'phrase'] },
  { name: 'Тревожность', note: 'Работа с тревожными мыслями', ids: ['worry', 'evidence', 'smer'] },
  { name: 'Долженствования', note: 'Личные правила и ожидания', ids: ['should', 'choice', 'good-enough'] },
];

const seed = (categories: { id: string; label: string }[], members: (id: string) => string[]): Folder[] =>
  categories.map(({ id, label }) => ({ id, name: label, ids: members(id), muted: false }));

let state: Record<FolderScope, Folder[]> = {
  // «Избранное» лежит только в «Все»: это системный чат
  chats: seed(CATEGORIES, (id) => CHATS.filter((chat) => !chat.favorites && (chat.category === id || (chat.extraCategories as string[] | undefined)?.includes(id))).map((chat) => chat.id)),
  tests: seed(TEST_CATEGORIES, (id) => LIBRARY.filter((item) => (item.categories as string[]).includes(id)).map((item) => item.id)),
  tasks: seed(TASK_CATEGORIES, (id) => TASK_LIBRARY.filter((item) => (item.categories as string[]).includes(id)).map((item) => item.id)),
};

const builtInSections = {
  chats: ['all'],
  tests: ['all', 'favorites'],
  tasks: ['all', 'favorites'],
};

// Системные разделы хранят только оформление. Состав вычисляется на экране.
const standard = new Map<string, Folder>();
for (const [scope, ids] of Object.entries(builtInSections)) {
  for (const id of ids) standard.set(scope + '/' + id, {
    id, name: id === 'all' ? 'Все' : 'Избранное', ids: [], muted: false,
  });
}

const sectionOrder = {
  chats: [...builtInSections.chats, ...state.chats.map(({ id }) => id)],
  tests: [...builtInSections.tests, ...state.tests.map(({ id }) => id)],
  tasks: [...builtInSections.tasks, ...state.tasks.map(({ id }) => id)],
};

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function commit(scope: FolderScope, folders: Folder[]) {
  state = { ...state, [scope]: folders };
  listeners.forEach((listener) => listener());
}

export const getFolderSections = (scope: FolderScope): readonly string[] => sectionOrder[scope];

export function useFolderSections(scope: FolderScope): readonly string[] {
  return useSyncExternalStore(subscribe, () => getFolderSections(scope));
}

export function moveFolderSection(scope: FolderScope, id: string, step: -1 | 1) {
  const order = sectionOrder[scope];
  const from = order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return;
  const next = order.slice();
  [next[from], next[to]] = [next[to], next[from]];
  sectionOrder[scope] = next;
  const folders = new Map(state[scope].map((folder) => [folder.id, folder]));
  commit(scope, next.flatMap((key) => {
    const folder = folders.get(key);
    return folder ? [folder] : [];
  }));
}

function patch(scope: FolderScope, id: string, change: Partial<Folder>) {
  const key = scope + '/' + id;
  const system = standard.get(key);
  if (system) {
    standard.set(key, { ...system, ...change });
    commit(scope, state[scope].slice());
    return;
  }
  const folder = state[scope].find((f) => f.id === id);
  if (!folder) return;
  commit(scope, state[scope].map((f) => (f === folder ? { ...folder, ...change } : f)));
}

/** Папки раздела по порядку чипсов */
export function useFolders(scope: FolderScope): readonly Folder[] {
  return useSyncExternalStore(subscribe, () => state[scope]);
}

/** Одна папка; undefined, если её уже нет (удалили) */
export function useFolder(scope: FolderScope, id: string): Folder | undefined {
  return useSyncExternalStore(subscribe, () => getFolder(scope, id));
}

export const getFolder = (scope: FolderScope, id: string): Folder | undefined => standard.get(scope + '/' + id) ?? state[scope].find((f) => f.id === id);

/** Весь ряд папок раздела вне React (обработчики и проверки) */
export const getFolders = (scope: FolderScope): readonly Folder[] => state[scope];

/** Название без лишних пробелов и не длиннее предела; пустое не годится */
/** Длина названия считается знаками, а не кодовыми единицами: эмодзи из двух единиц — один знак, и обрезка не рвёт его пополам */
export const nameLength = (name: string) => Array.from(name).length;
export const cleanFolderName = (name: string) => Array.from(name.replace(/\s+/g, ' ').trim()).slice(0, FOLDER_NAME_MAX).join('').trim();

/** Только что созданные папки: пока в них ничего не тронули, при выходе с экрана настроек они убираются */
const fresh = new Set<string>();
const touched = (id: string) => fresh.delete(id);

/** Папку только что создали и пока ничего в ней не трогали (экран настроек сразу ставит курсор в название) */
export const isFreshFolder = (id: string) => fresh.has(id);

let serial = 0;

/** Новая пустая папка в конце ряда; возвращает её адрес */
export function createFolder(scope: FolderScope): string {
  serial += 1;
  const id = `folder-${serial}`;
  fresh.add(id);
  sectionOrder[scope] = [...sectionOrder[scope], id];
  commit(scope, [...state[scope], { id, name: scope === 'tasks' ? 'Новый сборник' : NEW_FOLDER_NAME, ids: [], muted: false }]);
  return id;
}

/** Папка с готовым составом (рекомендованные папки): добавляется в конец ряда */
export function addFolderWith(scope: FolderScope, name: string, ids: string[]): string {
  serial += 1;
  const id = `folder-${serial}`;
  sectionOrder[scope] = [...sectionOrder[scope], id];
  commit(scope, [...state[scope], { id, name: cleanFolderName(name), ids, muted: false }]);
  return id;
}

/** Переименовать; пустое название игнорируется, чипс без подписи не нужен */
export function renameFolder(scope: FolderScope, id: string, name: string) {
  const next = cleanFolderName(name);
  if (!next) return;
  touched(id);
  patch(scope, id, { name: next });
}

/** Цвет чипса, подписи на нём и кружка-счётчика; undefined возвращает обычный */
export function setFolderPaint(scope: FolderScope, id: string, paint: FolderPaint) {
  touched(id);
  patch(scope, id, paint);
}

/** Заменить состав папки (окно выбора) */
export function setFolderItems(scope: FolderScope, id: string, ids: string[]) {
  touched(id);
  patch(scope, id, { ids });
}

export function removeFromFolder(scope: FolderScope, id: string, itemId: string) {
  const folder = getFolder(scope, id);
  if (!folder) return;
  touched(id);
  patch(scope, id, { ids: folder.ids.filter((x) => x !== itemId) });
}

/** Переключить уведомления папки; возвращает, выключены ли они теперь */
export function toggleFolderMuted(scope: FolderScope, id: string): boolean {
  const folder = getFolder(scope, id);
  if (!folder) return false;
  patch(scope, id, { muted: !folder.muted });
  return !folder.muted;
}

/** Сдвинуть пользовательскую папку относительно соседней пользовательской папки. */
export function moveFolder(scope: FolderScope, id: string, step: -1 | 1) {
  const folders = state[scope];
  const from = folders.findIndex((f) => f.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= folders.length) return;
  const next = folders.slice();
  [next[from], next[to]] = [next[to], next[from]];
  const first = folders[from].id;
  const second = folders[to].id;
  sectionOrder[scope] = sectionOrder[scope].map((key) => key === first ? second : key === second ? first : key);
  commit(scope, next);
}

export function deleteFolder(scope: FolderScope, id: string) {
  fresh.delete(id);
  if (standard.has(scope + '/' + id) || !getFolder(scope, id)) return;
  sectionOrder[scope] = sectionOrder[scope].filter((key) => key !== id);
  commit(scope, state[scope].filter((f) => f.id !== id));
}

/** Выход с экрана настроек: папка, которую создали и ничего в ней не тронули, убирается — пустой «Новой папки» никто не хотел */
export function discardUntouchedFolder(scope: FolderScope, id: string) {
  if (fresh.has(id)) deleteFolder(scope, id);
}
