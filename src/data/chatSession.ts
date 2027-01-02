import { readText, writeText, storedFile, saveFile, unreadableHistory } from '../shared/storage/sessionVault';
import { useEffect, useSyncExternalStore } from 'react';
import { linkedResultId } from './resultLinks';
import type { Chat } from './chats';
import type { MessageGroup } from './messages';

// Данные прототипа ограничены вкладкой. Отказ хранилища не должен блокировать ввод.
const prefix = 'seans-dialog-v1:';
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(readText(prefix + key) ?? 'null') ?? fallback; }
  catch { return fallback; }
}
function write(key: string, value: unknown, keepPrevious = false) {
  try {
    writeText(prefix + key, value ? JSON.stringify(value) : null);
    return true;
  } catch {
    // У бланков не восстанавливаем старые ответы. Для переписки оставляем
    // последнюю успешную запись до тех пор, пока новая не поместится.
    if (!keepPrevious && key.startsWith('pass:')) {
      try { sessionStorage.removeItem(prefix + key); } catch { /* приватный режим */ }
    }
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

// Индекс и история пишутся независимо. Для каждого ключа держим только
// последнюю неудачную запись. Повтор записи не отправляет сообщение снова.
const pending = new Map<string, unknown>();
const saveListeners = new Set<() => void>();
function writeDialog(key: string, value: unknown) {
  const failed = pending.has(key);
  if (write(key, value, true)) pending.delete(key);
  else pending.set(key, value);
  if (failed !== pending.has(key)) saveListeners.forEach(fn => fn());
}

// blob: действителен только в текущем документе. Храним данные один раз
// в той же вкладке, отдельно от истории: при смене статуса фото не переписываем.
// Если файл не поместится, подпись, номер сообщения и ответы сохранятся.
const attachments = new Map<string, Set<string>>();
const localFiles = new Map<string, Blob>();
const restoredFiles = new Map<string, string | null>();

export function createAttachmentUrl(file: Blob) {
  const url = URL.createObjectURL(file);
  localFiles.set(url, file);
  return url;
}

const loading = new Set<string>();
const filesChanged = new Set<() => void>();
function subscribeFile(change: () => void) {
  filesChanged.add(change);
  return () => { filesChanged.delete(change); };
}

export function useAttachment(url: string) {
  const local = !url.startsWith('blob:') || localFiles.has(url);
  const source = useSyncExternalStore(subscribeFile, () => local ? url : restoredFiles.get(url));
  useEffect(() => {
    if (source !== undefined || loading.has(url)) return;
    loading.add(url);
    const key = 'media:' + url;
    const finish = (result: string | null) => {
      loading.delete(url);
      if (referenced(url)) restoredFiles.set(url, result);
      else if (result?.startsWith('blob:')) URL.revokeObjectURL(result);
      filesChanged.forEach(change => change());
    };
    const blob = storedFile(prefix + key);
    if (blob) void blob.then(file => finish(URL.createObjectURL(file)), () => finish(null));
    else finish(read<string | null>(key, null)); // Старый data: или вкладка без IndexedDB.
  }, [source, url]);
  return source;
}

function referenced(url: string) {
  for (const urls of attachments.values()) if (urls.has(url)) return true;
  return false;
}

// Для большого файла не создаём строку base64, превышающую типичную
// квоту sessionStorage (5 МиБ). Вкладка продолжает показывать сам файл.
const readFailed = Symbol('media');
function saveAttachment(url: string, file: Blob) {
  const key = 'media:' + url;
  void saveFile(prefix + key, file, () => referenced(url)).then(() => {
    if (pending.delete(key)) saveListeners.forEach(fn => fn());
  }, () => {
    if (referenced(url)) saveLegacyAttachment(url, file);
  });
}

function saveLegacyAttachment(url: string, file: Blob) {
  const key = 'media:' + url;
  const failed = () => {
    if (!referenced(url)) return;
    pending.set(key, readFailed);
    saveListeners.forEach(fn => fn());
  };
  if (file.size * 4 / 3 > 5 * 1024 * 1024) return failed();
  const reader = new FileReader();
  reader.onload = () => {
    if (referenced(url)) writeDialog(key, reader.result);
  };
  reader.onerror = failed;
  reader.readAsDataURL(file);
}

function trackAttachments(id: string, groups: MessageGroup[]) {
  const before = attachments.get(id);
  const next = new Set<string>();
  const fresh: string[] = [];
  for (const group of groups) for (const message of group.messages) {
    const url = message.image ?? message.file?.url;
    if (!url?.startsWith('blob:') || next.has(url)) continue;
    if (localFiles.has(url) && !referenced(url)) fresh.push(url);
    next.add(url);
  }
  attachments.set(id, next);
  for (const url of fresh) saveAttachment(url, localFiles.get(url)!);
  before?.forEach(url => {
    if (referenced(url)) return;
    writeDialog('media:' + url, null);
    const restored = restoredFiles.get(url);
    if (restored?.startsWith('blob:')) URL.revokeObjectURL(restored);
    restoredFiles.delete(url);
  });
}

function dialogKeys(id: string) {
  return [
    'index', 'history:' + id, 'draft:' + id, 'draft:notes:' + id, 'draft:info:' + id,
    'draft:case:notes:' + id, 'draft:case:notes:' + id + ':title',
    'draft:case:info:' + id, 'draft:case:info:' + id + ':title',
    ...Array.from(attachments.get(id) ?? [], url => 'media:' + url),
  ];
}
export function hasDialogSaveError(id: string) {
  return pending.size > 0 && dialogKeys(id).some(key => pending.has(key));
}
function subscribeSave(fn: () => void) {
  saveListeners.add(fn);
  return () => saveListeners.delete(fn);
}
// Удаляем результат только после сохранения истории без его карточки.
function afterHistorySaved(id: string, done: () => void) {
  const key = 'history:' + id;
  if (!pending.has(key)) return done();
  const unsubscribe = subscribeSave(() => {
    if (pending.has(key)) return;
    unsubscribe();
    done();
  });
}

export function useDialogSaveError(id: string) {
  return useSyncExternalStore(subscribeSave, () => hasDialogSaveError(id));
}
export function retryDialogSave(id: string) {
  for (const key of dialogKeys(id)) {
    if (!pending.has(key)) continue;
    const value = pending.get(key);
    if (value === readFailed) {
      const url = key.slice('media:'.length);
      const file = localFiles.get(url);
      if (file) saveAttachment(url, file);
    } else writeDialog(key, value);
  }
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
  writeDialog('draft:' + id, value);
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
  if (unreadableHistory(id)) return [];
  const history = read<MessageGroup[] | null>('history:' + id, null);
  if (history && !attachments.has(id)) trackAttachments(id, history);
  return history;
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

const removedResults = new Set<(id: string) => void>();

/** У тестов и заданий независимые подписчики, но общий источник удаления карточек. */
export function resultEvents<T extends { id: string }>(readResults: () => T[], replace: (items: T[]) => void) {
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(listener => listener());
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  removedResults.add(id => {
    const current = readResults();
    const next = current.filter(item => item.id !== id);
    if (next.length === current.length) return;
    replace(next);
    emit();
  });
  return { emit, subscribe };
}

export function forgetDialogResult(chatId: string, href?: string) {
  const id = linkedResultId(href);
  if (!id) return;
  removedResults.forEach(listener => listener(id));
  // Пока удаление карточки не записано, старая копия истории должна открываться.
  afterHistorySaved(chatId, () => write('result:' + id, null));
}

const previous = new Map<string, MessageGroup[]>();

/** Публикуем карточку только после записи результата и самой истории.
 * Если второй шаг не удался, оставляем исходную историю и черновик для повтора. */
export function saveDialogResult(chatId: string, result: { id: string }, groups: MessageGroup[]) {
  const key = 'result:' + result.id;
  if (!write(key, result, true)) return false;
  const history = 'history:' + chatId;
  if (!write(history, groups, true)) {
    write(key, null);
    return false;
  }
  previous.set(chatId, groups);
  trackAttachments(chatId, groups);
  if (pending.delete(history)) saveListeners.forEach(fn => fn());
  return true;
}

let previousChats: Chat[] | undefined;
let previousId = 0;
export function persistDialogs(chats: Chat[], histories: Record<string, MessageGroup[]>, nextId: number) {
  if (previousChats !== chats || previousId !== nextId) {
    writeDialog('index', { chats: chats.filter(c => !c.kind), nextId, date: new Date().toDateString() });
    previousChats = chats;
    previousId = nextId;
  }
  for (const chat of chats) {
    const groups = histories[chat.id];
    if (chat.kind || !groups || unreadableHistory(chat.id) || previous.get(chat.id) === groups) continue;
    previous.set(chat.id, groups);
    writeDialog('history:' + chat.id, groups);
    trackAttachments(chat.id, groups);
  }
  // Одно вложение может встречаться ещё и в пересылке в группе.
  for (const url of localFiles.keys()) {
    if (referenced(url) || chats.some(chat => chat.kind && histories[chat.id]?.some(group =>
      group.messages.some(m => m.image === url || m.file?.url === url)))) continue;
    URL.revokeObjectURL(url);
    localFiles.delete(url);
  }
}
export function forgetDialog(id: string) {
  previous.delete(id);
  trackAttachments(id, []);
  attachments.delete(id);
  writeDialog('history:' + id, null);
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
