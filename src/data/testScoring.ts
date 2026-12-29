import { scoreBdi, scoreBhs } from './beckScoring';
import { bdiResult, bhsResult, gad7Result, rsesResult, ittResult, osrResult, pfq5Result, phq9Result, scl90Result, smolResult, sqResult, itoResult, type ConclusionData } from './conclusions';
import { scoreItt } from './ittScoring';
import { scoreOsr } from './osrScoring';
import { scorePfq5 } from './pfq5Scoring';
import { scoreScl90 } from './scl90Scoring';
import { scoreGad7, scorePhq9, scoreRses } from './screeningScoring';
import { scoreIto } from './itoScoring';
import { scoreSq } from './sqScoring';
import { scoreSmol } from './smolScoring';
import { getRun, runInfo, storeTestResult, type SelfResult } from './selfTest';

/** Тесты, которые уже умеют считать результат; остальным «Пройти самому» пока недоступно */
const SCORERS: Record<string, (answers: number[], form: string, info: ConclusionData['info']) => ConclusionData> = {
  smol: (answers, form, info) => {
    const scores = scoreSmol(answers, form === 'Женская');
    return smolResult(scores.t, info, scores.validity);
  },
  bdi: (answers, _form, info) => bdiResult(scoreBdi(answers), info),
  bhs: (answers, _form, info) => bhsResult(scoreBhs(answers), info),
  // Мужская форма — нормы для взрослых и юношей, женская — для девушек
  itt: (answers, form, info) => ittResult(scoreItt(answers, form === 'Женская'), info),
  ocr: (answers, _form, info) => osrResult(scoreOsr(answers), info),
  gad7: (answers, _form, info) => gad7Result(scoreGad7(answers), info),
  rses: (answers, _form, info) => rsesResult(scoreRses(answers), info),
  phq9: (answers, _form, info) => phq9Result(scorePhq9(answers), info),
  sq: (answers, _form, info) => sqResult(scoreSq(answers), info),
  ito: (answers, _form, info) => itoResult(scoreIto(answers), info),
  scl90: (answers, _form, info) => scl90Result(scoreScl90(answers), info),
  '5pfq': (answers, _form, info) => pfq5Result(scorePfq5(answers), info),
};

/**
 * Заключение по готовым ответам: так считается и самостоятельное прохождение, и результат клиента.
 * Вернёт undefined, если для теста ещё нет подсчёта.
 */
export function conclusionFromAnswers(
  testId: string,
  answers: number[],
  form: string,
  info: ConclusionData['info'],
): ConclusionData | undefined {
  return SCORERS[testId]?.(answers, form, info);
}

/**
 * Посчитать результат по всем ответам и сохранить его. Если включено «Сохранить бланк», вместе с результатом
 * сохраняются ответы (по ним в заключении открывается бланк). В «Избранное» приходит сообщение с кнопкой к результату.
 * Вернёт undefined при неполном бланке или отказе записи. В обоих случаях можно продолжить.
 */
export function finishRun(testId: string, total: number, form: string, saveBlank: boolean, runKey = testId, finishedAt = Date.now()): SelfResult | undefined {
  const run = getRun(runKey);
  const score = SCORERS[testId];
  const answers = Array.from({ length: total }, (_, i) => run.answers[i]);
  if (!score || answers.some((a) => a === undefined)) return undefined;
  const data = score(answers, form, runInfo(run.startedAt ?? finishedAt, finishedAt));
  return storeTestResult(testId, form, saveBlank, runKey, finishedAt, data);
}
