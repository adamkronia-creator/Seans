import { useSyncExternalStore } from 'react';
import { linkedResultId } from './resultLinks';
import type { Chat } from './chats';
import type { MessageGroup } from './messages';

// Данные прототипа ограничены вкладкой. Отказ хранилища не должен блокировать ввод.
const prefix = 'seans-dialog-v1:';
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(sessionStorage.getItem(prefix + key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}
function write(key: string, value: unknown) {
  try {
    if (value) sessionStorage.setItem(prefix + key, JSON.stringify(value));
    else sessionStorage.removeItem(prefix + key);
    return true;
  } catch {
    // Не восстанавливаем старую копию после удаления или изменения.
    try { sessionStorage.removeItem(prefix + key); } catch { /* приватный режим */ }
    return false;
  }
}

// Обычные незавершённые бланки живут только в текущей вкладке.
// Каждый бланк хранится отдельно, чтобы при вводе не переписывать остальные ответы.
type DraftKind = 'test' | 'task';
export function passDrafts<T>(kind: DraftKind, valid: (run: T) => boolean) {
  const runs = new Map<string, T>();
  const start = 'pass:' + kind + ':';
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (!key?.startsWith(prefix + start)) continue;
      const run = read<T | null>(key.slice(prefix.length), null);
      if (run && valid(run)) runs.set(key.slice(prefix.length + start.length), run);
    }
  } catch { /* Если хранилище недоступно, продолжаем в памяти. */ }
  return runs;
}

export function storePassDraft(kind: DraftKind, id: string, value?: unknown) {
  return write('pass:' + kind + ':' + id, value);
}

const listeners = new Set<() => void>();
const drafts = new Map<string, string>();
export function getDraft(id: string): string {
  if (!drafts.has(id)) drafts.set(id, read('draft:' + id, ''));
  return drafts.get(id)!;
}
export function saveDraft(id: string, value: string) {
  if (getDraft(id) === value) return;
  drafts.set(id, value);
  write('draft:' + id, value);
  listeners.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function useDraft(id: string) {
  return useSyncExternalStore(subscribe, () => getDraft(id));
}

type Session = { chats: Chat[]; nextId: number; date: string };
export const session = read<Session | null>('index', null);
export function savedHistory(id: string) {
  return read<MessageGroup[] | null>('history:' + id, null);
}
// Восстанавливаем только результаты, на которые ещё ссылаются сообщения этой вкладки.
// Постоянные записи хранятся отдельно, вместе с журналом.
export function savedResults<T extends { id: string }>(chatId: string, kind: 'test' | 'task'): T[] {
  const results = new Map<string, T>();
  for (const group of savedHistory(chatId) ?? []) {
    for (const message of group.messages) {
      if (!message[kind] || message.testKind !== 'passed' || message.assignment) continue;
      const id = linkedResultId(message.buttons?.[0]?.href);
      if (!id) continue;
      const result = read<T | null>('result:' + id, null);
      if (result?.id === id) results.set(id, result);
    }
  }
  return [...results.values()].reverse();
}

export function forgetDialogResult(href?: string) {
  const id = linkedResultId(href);
  if (id) write('result:' + id, null);
}

export function saveDialogResult<T extends { id: string }>(result: T) {
  write('result:' + result.id, result);
}

const previous = new Map<string, MessageGroup[]>();
let previousChats: Chat[] | undefined;
let previousId = 0;
export function persistDialogs(chats: Chat[], histories: Record<string, MessageGroup[]>, nextId: number) {
  if (previousChats !== chats || previousId !== nextId) {
    write('index', { chats: chats.filter(c => !c.kind), nextId, date: new Date().toDateString() });
    previousChats = chats;
    previousId = nextId;
  }
  for (const chat of chats) {
    const groups = histories[chat.id];
    if (chat.kind || !groups || previous.get(chat.id) === groups) continue;
    previous.set(chat.id, groups);
    // Временные ссылки на локальные файлы не переживают перезагрузку.
    write('history:' + chat.id, groups.map(g => ({
      ...g, messages: g.messages.filter(m => !m.image?.startsWith('blob:') && !m.file?.url.startsWith('blob:')),
    })).filter(g => g.messages.length));
  }
}
export function forgetDialog(id: string) {
  previous.delete(id);
  write('history:' + id, null);
  saveDraft(id, '');
  saveDraft('notes:' + id, '');
  saveDraft('info:' + id, '');
}

// Запрос передаётся только при переходе из результатов, без записи текста в адрес.
let lookup: { chatId: string; query: string } | undefined;
export function openMatch(chatId: string, query: string) {
  lookup = { chatId, query };
}
export function takeMatch(chatId: string) {
  const match = lookup;
  lookup = undefined;
  return match?.chatId === chatId ? match.query : undefined;
}
