import type { Message } from './messages';
import type { TaskResult, TaskRun } from './selfTask';
import { readTaskEntries, readTaskStorage, writeTaskStorage } from './taskJournal';

// У каждого назначения и каждой записи свой ключ. Старые общие снимки v1
// читаем при запуске, изменения вносим только в соответствующий объект v2.
const prefix = 'seans-task-v2:';
const messageKey = (chat: string, id: string) => prefix + 'message:' + chat + ':' + id;
const slotKey = (run: string, number: number) => prefix + 'run:' + JSON.stringify([run, number]);
export const journalId = () => globalThis.crypto?.randomUUID?.()
  ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

type Messages = Record<string, Record<string, Message | null>>;
type Change = { chat: string; id: string; message: Message | null };
type Slot = { run: string; draft?: TaskRun; result?: never } | { run: string; result: TaskResult; card: Message };
const legacy = readTaskStorage<{ drafts: [string, TaskRun][]; results: TaskResult[] }>(
  'seans-task-journal-v1', { drafts: [], results: [] });
const drafts = new Map(legacy.drafts);
const results = [...legacy.results];
const messages = readTaskStorage<Messages>('seans-task-journal-messages-v1', {});
const versions = new Map<string, string>();

function restore() {
  const changes: Change[] = [];
  const slots: Slot[] = [];
  readTaskEntries(prefix, (key, value, raw) => {
    if (key.startsWith(prefix + 'run:')) {
      const slot = value as Slot;
      if (!slot?.run || (slot.result && !slot.card?.id)) return;
      if (!slot.result) versions.set(key, raw);
      slots.push(slot);
    } else if (key.startsWith(prefix + 'message:')) {
      const change = value as Change;
      if (change?.id && change.chat) changes.push(change);
    }
  });

  // Порядок перечисления ключей не определён. Сначала заменяем старые
  // черновики, затем накладываем актуальные и учитываем удалённые карточки.
  for (const slot of slots) {
    drafts.delete(slot.run);
    if (slot.result) {
      results.push(slot.result);
      (messages.favorites ??= {})[slot.card.id] = slot.card;
    }
  }
  for (const slot of slots) if (!slot.result && slot.draft) drafts.set(slot.run, slot.draft);
  for (const { chat, id, message } of changes) (messages[chat] ??= {})[id] = message;
}
restore();

export const restoredJournal = { messages, drafts, results };

export function saveJournalMessage(chat: string, id: string, message: Message | null) {
  return writeTaskStorage(messageKey(chat, id), { chat, id, message });
}

export function currentAssignment(chat: string, fallback: Message) {
  const change = readTaskStorage<Change | null>(messageKey(chat, fallback.id), null);
  return change ? change.message : fallback;
}

export const journalConflict = 'Запись изменена в другой вкладке. Скопируйте свои правки и обновите страницу.';
export const journalFailure = 'Не удалось сохранить запись. Проверьте свободное место и повторите попытку.';

// Пока запись редактируется, слот содержит черновик. Завершение заменяет
// его сразу результатом и карточкой за один setItem. Дальше слот не меняется.
export function writeJournalSlot(number: number, slot: Slot): string | undefined {
  const key = slotKey(slot.run, number);
  try {
    const expected = versions.get(key) ?? null;
    if (localStorage.getItem(key) !== expected) return journalConflict;
    const raw = JSON.stringify(slot);
    localStorage.setItem(key, raw);
    if (slot.result) versions.delete(key);
    else versions.set(key, raw);
  } catch {
    return journalFailure;
  }
}
