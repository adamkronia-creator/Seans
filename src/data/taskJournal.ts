import type { Message, MessageGroup } from './messages';
import { recordsText } from './taskValues';

export function taskAssignments(groups: MessageGroup[]) {
  return groups.flatMap(({ messages }) => messages).filter((message) => message.task && message.taskOptions?.permanent && message.testKind !== 'passed').reverse();
}

export function assignmentMessages(groups: MessageGroup[], id: string) {
  return groups.flatMap(({ messages }) => messages).filter((message) => message.assignment === id && message.record);
}

export function assignmentEnd(message: Message): Date | undefined {
  const days = message.taskOptions?.permanent?.days;
  if (!days || !message.createdAt) return undefined;
  const end = new Date(message.createdAt);
  end.setDate(end.getDate() + days);
  return end;
}

export function journalStatus(message: Message, count: number, now = Date.now()) {
  const limit = message.taskOptions?.permanent?.limit;
  const end = assignmentEnd(message);
  if (limit && count >= limit) return 'Лимит записей достигнут';
  if (end && now >= end.getTime()) return 'Срок ведения истёк';
  return message.assignmentClosed ? 'Приём записей завершён' : '';
}

export const journalProgress = (message: Message, count: number) => recordsText(count, message.taskOptions?.permanent?.limit);
export const journalDate = (date: Date) => date.toLocaleDateString('ru-RU');

export function readTaskStorage<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeTaskStorage(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Читаем каждый объект один раз. Неисправная запись не скрывает остальные. */
export function readTaskEntries(prefix: string, visit: (key: string, value: unknown, raw: string) => void) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      let value: unknown;
      try { value = JSON.parse(raw); } catch { continue; }
      visit(key, value, raw);
    }
  } catch { /* Хранилище недоступно. Запись сообщит об ошибке. */ }
}
