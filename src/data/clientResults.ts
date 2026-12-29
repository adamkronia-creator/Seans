import type { ConclusionData } from './conclusions';
import { clientResultId } from './resultLinks';
import { conclusionFromAnswers } from './testScoring';
import { RUNS, type ClientRun } from './clientRuns';

/*
 * Результаты тестов, которые прошли клиенты (пока только Максим). Психолог открывает их кнопкой «Посмотреть»
 * в сообщении о пройденном тесте, карточкой на вкладке «Тесты» и записью в «Событиях».
 * Заключение считается по ответам клиента теми же подсчётами, что и самостоятельное прохождение психолога,
 * поэтому выглядит так же и содержит ту же кнопку к бланку со всеми ответами.
 */

interface ClientResult {
  /** «<чат>-<тест>»: см. clientResultId */
  id: string;
  chatId: string;
  testId: string;
  /** Заключение; нет у теста, для которого ещё не заведены бланк и подсчёт */
  data?: ConclusionData;
  /** Форма бланка, по которой клиент проходил тест (от неё зависят нормы) */
  form: string;
  /** Номер вопроса (с 0) → номер выбранного ответа: по ним открывается бланк клиента */
  answers?: Record<number, number>;
}

/** Возраст клиента на момент прохождения: Максим родился 14.03.1997, тесты пройдены в сентябре 2026 */
const AGE: Record<string, string> = { maxim: '29 лет' };

function build({ chatId, testId, form, pass }: ClientRun): ClientResult {
  const base = { id: clientResultId(chatId, testId), chatId, testId, form };
  if (!pass) return base;
  const age = AGE[chatId];
  const info = { date: pass.date, time: pass.time, duration: pass.duration, ...(age ? { age } : {}) };
  const data = conclusionFromAnswers(testId, pass.answers, form, info);
  return {
    ...base,
    ...(data ? { data } : {}),
    answers: Object.fromEntries(pass.answers.map((answer, i) => [i, answer])),
  };
}

const RESULTS: ClientResult[] = RUNS.map(build);

/** Результат клиента по его номеру; undefined, если такого нет */
export const findClientResult = (id: string): ClientResult | undefined => RESULTS.find((r) => r.id === id);
