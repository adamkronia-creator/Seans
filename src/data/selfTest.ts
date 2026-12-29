import type { SentTestOptions } from './messages';
import { onResultRemoved, passDrafts, savedResults, storePassDraft } from './chatSession';
import { useSyncExternalStore } from 'react';
import { receiveResult } from './chatStore';
import type { ConclusionData } from './conclusions';
import { LIBRARY } from './library';

/*
 * Самостоятельное прохождение теста («Пройти или отправить» → «Пройти»).
 * Пока тест не завершён, ответы и время начала лежат в «прохождении» (можно выйти из бланка и вернуться).
 * Завершённый тест становится «результатом»: он виден в «Избранное» → «Тесты», а в чат «Избранное»
 * приходит сообщение с кнопкой к результату. Результат хранится в той же вкладке, что и сообщение.
 */

/** Чат, куда приходят результаты самостоятельных прохождений */
export const FAVORITES_CHAT = 'favorites';

export interface SelfResult {
  runKey: string;
  previous?: Record<string, number>;
  id: string;
  testId: string;
  data: ConclusionData;
  /** Форма бланка, по которой считали (от неё зависят нормы) */
  form: string;
  /** Дата прохождения для карточки в «Тесты»: «дд.мм» */
  date: string;
  /** Номер вопроса (с 0) → номер выбранного ответа; есть, только если при прохождении была включена «Сохранить бланк» */
  answers?: Record<number, number>;
}

interface SelfRun {
  unsaved?: boolean;
  settings?: { form: string; shuffle: boolean; saveBlank: boolean };
  order?: number[];
  position?: number;
  /** Номер вопроса (с 0) → номер выбранного ответа */
  answers: Record<number, number>;
  /** Время первого ответа: от него считается длительность */
  startedAt?: number;
}

const EMPTY: SelfRun = { answers: {} };
const runs = passDrafts<SelfRun>('test', run => !!run.answers && typeof run.answers === 'object');
function saveRun(key: string, run: SelfRun) {
  const draft = { ...run, unsaved: undefined };
  runs.set(key, storePassDraft('test', key, draft) ? draft : { ...draft, unsaved: true });
}
/** Завершённые прохождения, новые сверху */
let results = savedResults<SelfResult>(FAVORITES_CHAT, 'test');
let nextResultId = Math.max(Date.now(), ...results.map(({ id }) => Number(id.slice(1)) || 0)) + 1;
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

export const getRun = (testId: string): SelfRun => runs.get(testId) ?? EMPTY;

/** Состояние прохождения теста; обновляется при каждом ответе */
export const useSelfRun = (testId: string): SelfRun => useSyncExternalStore(subscribe, () => getRun(testId));

/** Все результаты самостоятельных прохождений, новые сверху */
export const useSelfResults = (): SelfResult[] => useSyncExternalStore(subscribe, () => results);

export const findSelfResult = (id: string) => results.find((r) => r.id === id);

/** Один результат по id; undefined, если такого нет (например, в другой вкладке) */
export const useSelfResult = (id: string): SelfResult | undefined =>
  useSyncExternalStore(subscribe, () => findSelfResult(id));

export function rememberQuestion(key: string, position: number) {
  const run = runs.get(key);
  if (!run || position < 0 || run.position === position) return;
  saveRun(key, { ...run, position });
  emit();
}

export function answerQuestion(testId: string, question: number, answer: number, settings?: SelfRun['settings']) {
  const run = getRun(testId);
  saveRun(testId, { settings, order: settings?.shuffle ? orders.get(testId) : undefined,
    position: question, startedAt: run.startedAt ?? Date.now(), answers: { ...run.answers, [question]: answer } });
  emit();
}

/** Порядок вопросов «Перемешать вопросы»: свой на каждое прохождение, пока оно не сброшено */
const orders = new Map<string, number[]>();
export function questionOrder(testId: string, total: number, shuffle: boolean): number[] {
  if (!shuffle) return Array.from({ length: total }, (_, i) => i);
  let order = orders.get(testId);
  if (!order) {
    const saved = getRun(testId).order;
    if (Array.isArray(saved) && saved.length === total && new Set(saved).size === total &&
      saved.every(i => Number.isInteger(i) && i >= 0 && i < total)) {
      orders.set(testId, saved);
      return saved;
    }
  }
  if (!order || order.length !== total) {
    order = Array.from({ length: total }, (_, i) => i);
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    orders.set(testId, order);
  }
  return order;
}

/** Сбросить начатое прохождение; готовые результаты остаются */
export function resetRun(testId: string) {
  runs.delete(testId);
  orders.delete(testId);
  storePassDraft('test', testId);
  emit();
}

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** «18 мин. 43 с.», «4 мин. 12 с.», «45 с.», «1 ч. 5 мин.» */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} ч. ${m} мин.`;
  return m > 0 ? `${m} мин. ${s} с.` : `${s} с.`;
}

/** Общая информация заключения: дата и время прохождения, длительность */
export function runInfo(startedAt: number, finishedAt: number): ConclusionData['info'] {
  const start = new Date(startedAt);
  const end = new Date(finishedAt);
  return {
    date: `${pad(start.getDate())}.${pad(start.getMonth() + 1)}.${start.getFullYear()}`,
    time: `${clock(start)}–${clock(end)}`,
    duration: formatDuration(finishedAt - startedAt),
  };
}

/** Пояснения в меню выбора формы бланка (без точки в конце, как все подписи настроек): тесты, где форма меняет подсчёт (нормы), и чем именно */
const FORM_HINT: Record<string, string> = {
  itt: 'От формы бланка зависят нормы для перевода баллов в стэны: мужская — для взрослых и юношей, женская — для девушек',
};

export const formHint = (testId: string): string => FORM_HINT[testId] ?? '';

/** Текст сообщения в «Избранном» о пройденном тесте */
const PASSED_TEXT: Record<string, string> = {
  smol: 'Вы прошли сокращённый многофакторный опросник для исследования личности «СМОЛ»',
  bdi: 'Вы прошли шкалу депрессии А. Бека «BDI»',
  bhs: 'Вы прошли шкалу безнадежности А. Бека «BHS»',
  itt: 'Вы прошли интегративный тест тревожности «ИТТ»',
  ocr: 'Вы прошли опросник суицидального риска «ОСР»',
  gad7: 'Вы прошли опросник генерализованного тревожного расстройства «GAD-7»',
  rses: 'Вы прошли шкалу самоуважения М. Розенберга «RSES»',
  phq9: 'Вы прошли опросник депрессивного состояния «PHQ-9»',
  sq: 'Вы прошли опросник Леонгарда-Шмишека «SQ»',
  ito: 'Вы прошли индивидуально-типологический опросник «ИТО»',
  scl90: 'Вы прошли симптоматический опросник «SCL-90»',
  '5pfq': 'Вы прошли пятифакторный опросник личности «5PFQ»',
};

const passedText = (testId: string) =>
  PASSED_TEXT[testId] ?? `Вы прошли тест «${LIBRARY.find((t) => t.id === testId)?.title ?? testId}»`;

/** Записать уже рассчитанное заключение и обновить список только после сохранения. */
export function storeTestResult(
  testId: string, form: string, saveBlank: boolean, runKey: string, finishedAt: number, data: ConclusionData,
): SelfResult | undefined {
  const run = getRun(runKey);
  const previous = results.find(item => item.runKey === runKey && item.form === form);
  const day = new Date(run.startedAt ?? finishedAt);
  const result: SelfResult = {
    runKey,
    previous: previous && Object.fromEntries(previous.data.scales.map(s => [s.code, s.score])),
    id: `r${nextResultId}`,
    testId,
    data,
    form,
    date: `${pad(day.getDate())}.${pad(day.getMonth() + 1)}`,
    ...(saveBlank ? { answers: { ...run.answers } } : {}),
  };
  if (!receiveResult(FAVORITES_CHAT, result, { text: passedText(testId), test: testId })) return undefined;
  nextResultId++;
  results = [result, ...results];
  runs.delete(runKey);
  orders.delete(runKey);
  storePassDraft('test', runKey);
  emit();
  return result;
}

/** Кнопка «Пройти» открывает тест с настройками из полученного сообщения. */
interface PassRequest extends SentTestOptions {
  toSelf?: boolean;
  runKey: string;
  testId: string;
  message: string;
}
let pendingPass: PassRequest | null = null;
export const requestPass = (request: PassRequest) => {
  pendingPass = request;
};
// Рендер может повториться. Сбрасываем запрос только после открытия экрана.
export function getPendingPass(testId: string) {
  return pendingPass?.testId === testId ? pendingPass : null;
}

export function consumePass(request: PassRequest) {
  if (pendingPass === request) pendingPass = null;
}
