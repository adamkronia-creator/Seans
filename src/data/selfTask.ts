import { activityTimes } from './activityTime';
import { onResultRemoved, passDrafts, savedResults, storePassDraft } from './chatSession';
import { useSyncExternalStore } from 'react';
import { getMessages, receiveResult } from './chatStore';
import { findClientTaskResult } from './clientTaskResults';
import { findLibraryTask } from './library';
import { FAVORITES_CHAT, formatDuration } from './selfTest';
import { getTaskVariant, type TaskVariant } from './taskVariants';
import { emptyValues, type TaskFormOptions, type TaskValues } from './taskValues';
import { journalStatus } from './taskJournal';
import { currentAssignment, journalFailure, journalId, restoredJournal, writeJournalSlot } from './journalStorage';
import type { Message } from './messages';

/*
 * Самостоятельное выполнение задания («Пройти или отправить» → «Пройти», а также задание, отправленное себе).
 * Пока задание не завершено, написанное и время начала лежат в «прохождении»: можно выйти из бланка и вернуться.
 * Завершённое задание становится «результатом»: он виден в «Избранное» → «Задания», а в чат «Избранное»
 * приходит сообщение с кнопкой к результату. Записи и черновики журнала хранятся на устройстве.
 */

/** Общие сведения о выполнении: дата, время и сколько заняло */
export interface TaskInfo {
  date: string;
  /** «чч:мм–чч:мм» */
  time: string;
  duration: string;
  /** Возраст клиента, если он известен (у результатов клиентов) */
  age?: string;
}

export interface TaskResult {
  id: string;
  taskId: string;
  /** Форма бланка, по которой выполняли задание */
  form: string;
  /** Сохраняем вид бланка на момент выполнения, даже если его вариант позже изменят. */
  variant?: TaskVariant;
  options?: Pick<TaskFormOptions, 'comment' | 'state'>;
  info: TaskInfo;
  /** Дата для карточки в «Задания»: «дд.мм» */
  date: string;
  /** Заполненный бланк */
  values: TaskValues;
  /** Постоянное задание: номер карточки-назначения в чате, к которой относится запись, и номер самой записи */
  assignment?: string;
  record?: number;
  savedAt?: number;
}

export interface TaskRun {
  passed?: string[];
  settings?: Pick<TaskFormOptions, 'singlePage' | 'comment' | 'state' | 'examples'> & { form: string };
  values: TaskValues;
  /** Время первого ответа: от него считается длительность */
  startedAt?: number;
  step?: string;
  panel?: number;
}

const EMPTY: TaskRun = { values: emptyValues() };
const runs = passDrafts<TaskRun>('task', run => !!run.values?.text && !!run.values.entries);
for (const [id, run] of restoredJournal.drafts) runs.set(id, run);
let results = [...restoredJournal.results, ...savedResults<TaskResult>(FAVORITES_CHAT, 'task')]
  .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
let nextResultId = Math.max(Date.now(), ...results.map(({ id }) => Number(id.slice(1)) || 0)) + 1;
export const assignmentRunKey = (id: string) => `assignment:${id}`;

const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());
onResultRemoved(id => {
  const next = results.filter(item => item.id !== id);
  if (next.length === results.length) return;
  results = next;
  emit();
});
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Снимок меняется только при переносе, добавлении или удалении запланированного дела.
const plannedTimes = () => [...runs.values()].flatMap(run => activityTimes(run.values)).sort((a, b) => a - b).join(',');
export function usePlannedTimes() {
  const snapshot = useSyncExternalStore(subscribe, plannedTimes);
  return snapshot ? snapshot.split(',').map(Number) : [];
}

export const getTaskRun = (taskId: string): TaskRun => runs.get(taskId) ?? EMPTY;

/** Состояние выполнения задания; обновляется при каждой правке */
export const useTaskRun = (taskId: string): TaskRun => useSyncExternalStore(subscribe, () => getTaskRun(taskId));

/** Все результаты самостоятельных выполнений, новые сверху */
export const useTaskResults = (): TaskResult[] => useSyncExternalStore(subscribe, () => results);

export const findTaskResult = (id: string) => results.find((r) => r.id === id);

/** Один результат по номеру; undefined, если такого нет (например, в другой вкладке) */
export const useTaskResult = (id: string): TaskResult | undefined => useSyncExternalStore(subscribe, () => findTaskResult(id));

const recordsOf = (assignment: string): number => results.filter((r) => r.assignment === assignment).length;

/** Сколько записей уже сделано по постоянному заданию (карточка-назначение в чате «Избранное»); без номера — 0 */
export const useAssignmentDraft = (id: string): boolean => useTaskRun(assignmentRunKey(id)).startedAt !== undefined;

export const useAssignmentRecords = (assignment: string): number => useSyncExternalStore(subscribe, () => (assignment ? recordsOf(assignment) : 0));

/** Номер собственного результата по виду («t1», «t2»…): у результатов тестов номера «r1», у результатов клиентов «<чат>-<задание>» */
const isSelfTaskId = (id: string): boolean => /^t\d+$/.test(id) || id.startsWith('t-journal-');

/** Номер относится к результату задания: собственному или клиента (остальные номера — результаты тестов) */
export const isTaskResultId = (id: string): boolean => isSelfTaskId(id) || findClientTaskResult(id) !== undefined;

const slotNumber = (key: string) => key.startsWith('assignment:') ? recordsOf(key.slice('assignment:'.length)) + 1 : 0;
const draftErrors = new Map<string, string>();
export const taskDraftError = (key: string) => draftErrors.get(key);

function saveTaskDraft(key: string) {
  const run = runs.get(key);
  if (!key.startsWith('assignment:') && !run?.values.entries.activities) return storePassDraft('task', key, run);
  const error = writeJournalSlot(slotNumber(key), { run: key, draft: run });
  if (error) {
    draftErrors.set(key, error);
    return false;
  }
  draftErrors.delete(key);
  storePassDraft('task', key);
  return true;
}

/** Изменить заполненное: время начала ставится при первой правке */
export function editTaskRun(taskId: string, change: (values: TaskValues) => TaskValues, step?: string, panel?: number, settings?: TaskRun['settings']) {
  const run = getTaskRun(taskId);
  runs.set(taskId, { ...run, settings: settings ?? run.settings, panel, ...(step && { step }), startedAt: run.startedAt ?? Date.now(), values: change(run.values) });
  const accepted = saveTaskDraft(taskId);
  emit();
  return accepted;
}

/** Запоминаем, где остановились, после появления ответов в черновике. */
export function setTaskRunStep(key: string, step: string, passed?: string[]) {
  const run = runs.get(key);
  if (!run || run.step === step) return;
  runs.set(key, { ...run, step, panel: 0, passed: passed ?? run.passed });
  saveTaskDraft(key);
  emit();
}

/** Сбросить начатое выполнение; готовые результаты остаются */
export function resetTaskRun(taskId: string) {
  const stored = taskId.startsWith('assignment:') || runs.get(taskId)?.values.entries.activities;
  if (stored) {
    const error = writeJournalSlot(slotNumber(taskId), { run: taskId });
    if (error) return error;
  }
  draftErrors.delete(taskId);
  runs.delete(taskId);
  storePassDraft('task', taskId);
  emit();
}

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function runInfo(startedAt: number, finishedAt: number): TaskInfo {
  const start = new Date(startedAt);
  return {
    date: `${pad(start.getDate())}.${pad(start.getMonth() + 1)}.${start.getFullYear()}`,
    time: `${clock(start)}–${clock(new Date(finishedAt))}`,
    duration: formatDuration(finishedAt - startedAt),
  };
}

const titleOf = (taskId: string) => findLibraryTask(taskId)?.title ?? 'Задание';

/**
 * Сохранить выполненное задание вместе с написанным: бланк сохраняется всегда. В «Избранное» приходит сообщение с кнопкой
 * к результату. У постоянного задания (`assignment` — карточка-назначение в чате) результат становится очередной записью.
 */
export function finishTaskRun(taskId: string, form: string, assignment?: string, draftKey?: string, options?: TaskFormOptions): TaskResult | { error: string } {
  const key = assignment ? assignmentRunKey(assignment) : draftKey ?? taskId;
  const run = getTaskRun(key);
  if (assignment) {
    const card = getMessages(FAVORITES_CHAT).flatMap((group) => group.messages).find((item) => item.id === assignment);
    const message = card && currentAssignment(FAVORITES_CHAT, card);
    if (!message?.toSelf || message.task !== taskId || !message.taskOptions?.permanent) return { error: 'Назначение недоступно' };
    const status = journalStatus(message, recordsOf(assignment));
    if (status) return { error: status };
    if (run.startedAt === undefined) return { error: 'Добавьте данные в запись' };
  }
  const now = Date.now();
  const startedAt = run.startedAt ?? now;
  const day = new Date(now);
  const record = assignment ? recordsOf(assignment) + 1 : undefined;
  const result: TaskResult = {
    id: assignment ? `t-journal-${journalId()}` : `t${nextResultId}`,
    taskId,
    form,
    info: runInfo(startedAt, now),
    savedAt: now,
    date: `${pad(day.getDate())}.${pad(day.getMonth() + 1)}`,
    values: run.values,
    variant: getTaskVariant(taskId),
    options: options && { comment: options.comment, state: options.state },
    ...(assignment && record ? { assignment, record } : {}),
  };
  let error: string | undefined;
  const saveEntry = record ? (card: Message) => {
    error = writeJournalSlot(record, { run: key, result, card });
    return !error;
  } : undefined;
  const saved = receiveResult(FAVORITES_CHAT, result, {
    text: record ? `Вы добавили запись ${record} в задание «${titleOf(taskId)}»` : `Вы выполнили задание «${titleOf(taskId)}»`,
    task: taskId,
    ...(assignment ? { assignment, record, createdAt: now } : {}),
  }, saveEntry);
  if (!saved) return { error: error ?? journalFailure };
  if (!assignment) {
    nextResultId++;
    if (run.values.entries.activities) writeJournalSlot(0, { run: key });
  }
  runs.delete(key);
  draftErrors.delete(key);
  storePassDraft('task', key);
  results = [result, ...results];
  emit();
  return result;
}
