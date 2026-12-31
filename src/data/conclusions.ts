import type { Pfq5Scores } from './pfq5Scoring';
import type { Scl90Scores } from './scl90Scoring';
import type { Phq9Scores } from './screeningScoring';
import { SMOL, BDI, BHS, GAD7, RSES, PHQ9, suicidalAlert } from '../content/interpretations/screening';
import { SQ } from '../content/interpretations/sq';
import { ITO } from '../content/interpretations/ito';
import { OSR, ITT } from '../content/interpretations/risk';
import { SCL90, scl90Alert } from '../content/interpretations/scl90';
import { PFQ5 } from '../content/interpretations/pfq5';

/*
 * Примеры заключений: условный результат клиента (мужская форма), по которому показаны все шкалы
 * и расшифровка диапазонов, как увидит психолог. Структура общая для всех тестов.
 */

type LevelTone = 'green' | 'yellow' | 'orange' | 'red' | 'darkred';

/** Диапазон баллов шкалы: границы, подписи и цвет */
export interface ConclusionLevel {
  key: string;
  from: number;
  to: number;
  /** Подпись диапазона в заголовке расшифровки: «40 — 69» */
  range: string;
  /** Подпись в легенде диаграммы и в чипе расшифровки */
  legend: string;
  chip: string;
  tone: LevelTone;
  /** Заголовок диапазона в расшифровке вместо «<chip> показатель», если так название не читается («Заострение черты») */
  heading?: string;
  /** «…что» + verdictPre + выделенное verdict + verdictPost */
  verdictPre: string;
  verdict: string;
  verdictPost: string;
}

export interface ConclusionScale {
  code: string;
  name: string;
  group: 'main' | 'extra';
  score: number;
  /** Максимум шкалы */
  max: number;
  /** Делится ли шкала на диапазоны (иначе только баллы) */
  leveled: boolean;
  /** Название шкалы в диаграммах общего обзора: «Шкала ипохондрии» */
  chartName?: string;
  /** Что измеряет шкала (продолжение после «—») */
  about: string;
  /** Ключ блока диаграммы (из `blocks`), если шкалы собраны в блоки */
  block?: string;
  /** Свои диапазоны и подписи оси, если у шкалы они отличаются от общих (у SCL-90 у каждой шкалы своя граница нормы) */
  levels?: ConclusionLevel[];
  ticks?: number[];
}

export interface ConclusionData {
  /** Возраст есть не всегда: при самостоятельном прохождении его не спрашивают, строка тогда скрыта */
  info: { date: string; time: string; duration: string; age?: string };
  /** Карточки шкал с полосой диапазонов и расшифровками */
  flat?: boolean;
  /** Сокращения шкал (Дм, Зс…) не показывать: в подписях только полные названия; 'extra' — только у дополнительных шкал */
  noCodes?: boolean | 'extra';
  /** Шкалы-полюса («Теплота — Равнодушие»): над столбцом левая черта слева, правая справа, без тире */
  polar?: boolean;
  /** Показывать ли общие диаграммы основных и дополнительных шкал и метки «Шкала …» */
  overview: boolean;
  /** Максимум шкал с диапазонами */
  max: number;
  levels: ConclusionLevel[];
  /** Подписи оси диаграммы */
  ticks: number[];
  scales: ConclusionScale[];
  /** Расшифровка: код шкалы → ключ диапазона → абзацы */
  interpretation: Record<string, Record<string, string[]>>;
  /** Одна общая диаграмма всех шкал («Шкалы тестирования») при `overview: false`; все полосы на оси 0–max */
  summary?: boolean;
  /** Блоки диаграмм вместо общих: у каждого свой заголовок и шкалы с `block` = ключу; под столбцами подписи оси, внизу маркеры диапазонов */
  blocks?: { key: string; title: string }[];
  /** Вывод по контрольным шкалам: согласованность ответов и возможность интерпретации */
  validity?: { ok: boolean; text: string };
  /** Своя система диапазонов для дополнительных шкал, если она отличается от общей (у ИТО: «достоверность сохранена / снижена») */
  extra?: { max: number; ticks: number[]; levels: ConclusionLevel[] };
  /** Предупреждение психологу над шкалами (например, ответ о суицидальных мыслях в PHQ-9); нет, если тревожных ответов не было */
  alert?: string;
  /** Подпись оси под каждой полосой (в блоках и общей диаграмме), если у шкал разная длина */
  axisEach?: boolean;
}

/** Диапазоны шкалы: свои, если заданы, иначе общие */
/** Показывать ли сокращение шкалы рядом с названием */
export const showsCode = (data: ConclusionData, scale: ConclusionScale): boolean => !(data.noCodes === true || (data.noCodes === 'extra' && scale.group === 'extra'));

export const levelsOf = (data: ConclusionData, scale?: ConclusionScale): ConclusionLevel[] => scale?.levels ?? data.levels;

export const levelOf = (data: ConclusionData, score: number, scale?: ConclusionScale): ConclusionLevel => {
  const levels = levelsOf(data, scale);
  return levels.find((l) => score >= l.from && score <= l.to) ?? levels[levels.length - 1];
};

/** Баллы, заданные «в порядке шкал» (по месту в списке `scales`): так коды шкал не нужно повторять в подсчёте */
const byOrder = (base: ConclusionData, values: number[]): Record<string, number> =>
  Object.fromEntries(base.scales.map((s, i) => [s.code, values[i]]));

/** Заключение по результату прохождения: баллы вместо условных, остальное (диапазоны, расшифровки) то же, что в примере */
function withScores(base: ConclusionData, scores: Record<string, number>, info: ConclusionData['info'], validity?: ConclusionData['validity']): ConclusionData {
  return { ...base, info, validity, scales: base.scales.map((s) => ({ ...s, score: scores[s.code] })) };
}

/** СМОЛ: Т-баллы по шкалам и вывод по контрольным шкалам */
export function smolResult(scores: Record<string, number>, info: ConclusionData['info'], validity: ConclusionData['validity']): ConclusionData {
  return withScores(SMOL, scores, info, validity);
}

/** BDI: общая сумма (шкала «Депрессия») и две подшкалы */
export function bdiResult(score: { total: number; cognitive: number; somatic: number }, info: ConclusionData['info']): ConclusionData {
  const [main, cognitive, somatic] = BDI.scales;
  return withScores(BDI, { [main.code]: score.total, [cognitive.code]: score.cognitive, [somatic.code]: score.somatic }, info);
}

/** BHS: сумма баллов безнадёжности */
export function bhsResult(score: number, info: ConclusionData['info']): ConclusionData {
  return withScores(BHS, { [BHS.scales[0].code]: score }, info);
}

/** GAD-7: сумма баллов тревожности */
export function rsesResult(score: number, info: ConclusionData['info']): ConclusionData {
  return withScores(RSES, { [RSES.scales[0].code]: score }, info);
}

export function gad7Result(score: number, info: ConclusionData['info']): ConclusionData {
  return withScores(GAD7, { [GAD7.scales[0].code]: score }, info);
}

/** PHQ-9: сумма баллов депрессии и предупреждение, если на девятый вопрос ответили не «Совсем нет» */
export function phq9Result(score: Phq9Scores, info: ConclusionData['info']): ConclusionData {
  return { ...withScores(PHQ9, { [PHQ9.scales[0].code]: score.total }, info), alert: suicidalAlert(score.suicidal) };
}

/** SQ: баллы десяти шкал в порядке шкал: Дм, Зс, Пд, Вз, Гт, Дс, Тр, Эк, Эм, Цк */
export function sqResult(scores: number[], info: ConclusionData['info']): ConclusionData {
  return withScores(SQ, byOrder(SQ, scores), info);
}

/** ИТО: баллы в порядке шкал (Эк, Сп, Аг, Рг, Ин, Сз, Тр, Лб, Ис, Агг); вывод о достоверности зависит от двух последних шкал */
export function itoResult(scores: number[], info: ConclusionData['info']): ConclusionData {
  const values = byOrder(ITO, scores);
  const limit = ITO.extra!.levels[0].to;
  const ok = values['Ис'] <= limit && values['Агг'] <= limit;
  const validity = ok
    ? ITO.validity
    : { ok: false, text: 'По контрольным шкалам есть основания для осторожности. Важно уточнить, как человек понял вопросы и как чувствовал себя при заполнении.' };
  return withScores(ITO, values, info, validity);
}

/** ОСР: «Общий балл» (0–29) и девять факторов в порядке шкал: Дм, Аф, Ун, Нс, СП, СК, Мк, ВП, АС */
export function osrResult(score: { total: number; factors: number[] }, info: ConclusionData['info']): ConclusionData {
  return withScores(OSR, byOrder(OSR, [score.total, ...score.factors]), info);
}

/** ИТТ: стэны СТ-С с компонентами (ЭД-С, АСТ-С, ФОБ-С, ОП-С, СЗ-С) и СТ-Л с компонентами (ЭД-Л … СЗ-Л), в порядке шкал */
export function ittResult(
  score: { situational: number; situationalComponents: number[]; personal: number; personalComponents: number[] },
  info: ConclusionData['info'],
): ConclusionData {
  const values = [score.situational, ...score.situationalComponents, score.personal, ...score.personalComponents];
  return withScores(ITT, byOrder(ITT, values), info);
}

/** SCL-90: GSI, PSDI, PST и девять шкал в порядке шкал (Сом, ОК, МС, Деп, Тр, Вр, Фоб, Пар, Пси); предупреждение, если на пункт 15 ответили не «Совсем нет» */
export function scl90Result(score: Scl90Scores, info: ConclusionData['info']): ConclusionData {
  const values = byOrder(SCL90, [score.gsi, score.psdi, score.pst, ...score.scales]);
  return { ...withScores(SCL90, values, info), alert: scl90Alert(score.suicidal) };
}

/** 5PFQ: по каждому фактору его балл и пять шкал, в порядке шкал: Эк/Ин, Пр/Об, Ск/Им, ЭУ/ЭН, Эксп/Практ. */
export function pfq5Result(score: Pfq5Scores, info: ConclusionData['info']): ConclusionData {
  const values = score.factors.flatMap((factor, f) => [factor, ...score.scales[f]]);
  return withScores(PFQ5, byOrder(PFQ5, values), info);
}

/** Пример заключения для теста из библиотеки; у остальных тестов пока нет */
export function conclusionFor(testId: string): ConclusionData | undefined {
  const examples: Record<string, ConclusionData> = { smol: SMOL, bdi: BDI, bhs: BHS, itt: ITT, ocr: OSR, gad7: GAD7, rses: RSES, phq9: PHQ9, sq: SQ, ito: ITO, scl90: SCL90, '5pfq': PFQ5 };
  return examples[testId];
}
