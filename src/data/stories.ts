import { useMemo, useSyncExternalStore } from 'react';
import { CURRENT_USER } from './chats';
import { useChats } from './chatStore';
import { AVATAR_GRADIENTS } from '../utils/initialsAvatar';

/** Одна история: текст на цветном фоне (номер фона — в STORY_BACKGROUNDS) */
export interface Story {
  id: string;
  text: string;
  bg: number;
  /** Подпись времени: «2 часа назад» */
  ago: string;
}

export interface StoryAuthor {
  /** 'me' или номер чата */
  id: string;
  name: string;
  avatar?: string;
  hidden?: boolean;
  stories: Story[];
}

export interface StoryFolder {
  id: string;
  name: string;
  storyIds: string[];
}

// В story.bg хранится номер фона. Сохраняем первые пять оттенков по порядку:
// голубой, коралловый, бирюзовый, фиолетовый, индиго. Далее оранжевый и розовый.
export const STORY_BACKGROUNDS = [1, 0, 2, 3, 5, 4, 6].map(index => {
  const [from, to] = AVATAR_GRADIENTS[index];
  // Осветляем обе точки для контраста с тёмным текстом истории.
  return `linear-gradient(155deg, color-mix(in srgb, ${from} 70%, white), color-mix(in srgb, ${to} 70%, white))`;
});

/** Старые записи содержат номер фона. Во всех представлениях используем текущую палитру. */
export function storyBackground(bg: number): string {
  return STORY_BACKGROUNDS[bg % STORY_BACKGROUNDS.length] ?? STORY_BACKGROUNDS[0];
}

const SEEN_KEY = 'seans.stories.seen';
const HIDDEN_KEY = 'seans.stories.hidden';
const OWN_KEY = 'seans.stories.own';
const FOLDERS_KEY = 'seans.stories.folders';

// Тестовые истории собеседников (придуманы); свои хранятся в браузере
const SEED: Record<string, Story[]> = {
  maxim: [
    { id: 'maxim-1', text: 'Сегодня впервые за месяц выспался.', bg: 2, ago: '3 часа назад' },
    { id: 'maxim-2', text: 'Прогулка помогает: 40 минут без телефона.', bg: 0, ago: '2 часа назад' },
    { id: 'maxim-3', text: 'Готов к сессии в четверг.', bg: 5, ago: '1 час назад' },
  ],
  vera: [{ id: 'vera-1', text: 'Дневник эмоций заполнен. Горжусь собой!', bg: 6, ago: '5 часов назад' }],
  vladislav: [
    { id: 'vlad-1', text: 'Прочитал про опросники — оказывается, их много.', bg: 1, ago: '4 часа назад' },
    { id: 'vlad-2', text: 'Какой опросник пройти первым?', bg: 4, ago: '4 часа назад' },
  ],
};

const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* хранилище недоступно: истории живут до перезагрузки */
  }
};

let seen = new Set<string>(Array.isArray(read(SEEN_KEY)) ? (read(SEEN_KEY) as string[]) : []);
const storedHidden = read(HIDDEN_KEY);
const hidden = new Set<string>(Array.isArray(storedHidden) ? storedHidden : []);
let own: Story[] = Array.isArray(read(OWN_KEY)) ? (read(OWN_KEY) as Story[]) : [];
const storedFolders = read(FOLDERS_KEY);
let folders: StoryFolder[] = Array.isArray(storedFolders) ? storedFolders.filter((folder) =>
  typeof folder?.id === 'string' && typeof folder.name === 'string'
    && Array.isArray(folder.storyIds) && folder.storyIds.every((id: unknown) => typeof id === 'string'),
) : [];
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Скрытие историй не меняет ни чат, ни его папки. */
export function setStoriesHidden(id: string, value: boolean) {
  if (id === 'me' || hidden.has(id) === value) return;
  if (value) hidden.add(id);
  else hidden.delete(id);
  write(HIDDEN_KEY, [...hidden]);
  emit();
}

export const markSeen = (id: string) => {
  if (seen.has(id)) return;
  seen = new Set(seen).add(id);
  write(SEEN_KEY, [...seen]);
  emit();
};

const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

/** Опубликовать свою историю */
export const addStory = (text: string, bg: number) => {
  own = [...own, { id: `me-${newId()}`, text, bg, ago: 'только что' }];
  write(OWN_KEY, own);
  emit();
};

function saveStoryFolders(next: StoryFolder[]) {
  folders = next;
  write(FOLDERS_KEY, folders);
  emit();
}

export function saveStoryFolder(name: string, id?: string): string {
  const clean = name.trim();
  if (id) {
    if (clean && folders.some((folder) => folder.id === id)) {
      saveStoryFolders(folders.map((folder) => folder.id === id ? { ...folder, name: clean } : folder));
    }
    return id;
  }
  if (!clean) return '';
  const folder = { id: newId(), name: clean, storyIds: [] };
  saveStoryFolders([...folders, folder]);
  return folder.id;
}

export function setFolderStories(id: string, storyIds: string[]) {
  const valid = new Set(own.map((story) => story.id));
  const ids = [...new Set(storyIds)].filter((storyId) => valid.has(storyId));
  saveStoryFolders(folders.map((folder) => folder.id === id ? { ...folder, storyIds: ids } : folder));
}

export function removeStoryFolder(id: string) {
  saveStoryFolders(folders.filter((folder) => folder.id !== id));
}

export const useOwnStories = () => useSyncExternalStore(subscribe, () => own);
export const useStoryFolders = () => useSyncExternalStore(subscribe, () => folders);

export const isSeen = (id: string) => seen.has(id);

/** Имя и аватар берём из текущего контакта, в том числе в архиве историй. */
export function useStoryAuthors(): StoryAuthor[] {
  const chats = useChats();
  const revision = useSyncExternalStore(subscribe, () => version);
  return useMemo(() => [
    { id: 'me', name: CURRENT_USER.name, stories: own },
    ...chats.filter(chat => SEED[chat.id]).map(chat => ({
      id: chat.id, name: chat.name, avatar: chat.avatar, stories: SEED[chat.id], hidden: hidden.has(chat.id),
    })),
  ], [chats, revision]);
}
