import { useSyncExternalStore } from 'react';
import { getTaskVariant, type TaskVariant } from './taskVariants';
import smolIcon from '../assets/tests/smol.webp';
import bhsIcon from '../assets/tests/bhs.webp';
import sqIcon from '../assets/tests/sq.webp';
import ittIcon from '../assets/tests/itt.webp';
import bdiIcon from '../assets/tests/bdi.webp';
import itoIcon from '../assets/tests/ito.webp';
import ocrIcon from '../assets/tests/ocr.webp';
import phq9Icon from '../assets/tests/phq9.webp';
import gad7Icon from '../assets/tests/gad7.webp';
import rsesIcon from '../assets/tests/rses.webp';
import pfqIcon from '../assets/tests/5pfq.webp';
import scl90Icon from '../assets/tests/scl90.webp';
import smolCover from '../assets/tests/covers/smol.webp';
import bhsCover from '../assets/tests/covers/bhs.webp';
import sqCover from '../assets/tests/covers/sq.webp';
import bdiCover from '../assets/tests/covers/bdi.webp';
import ittCover from '../assets/tests/covers/itt.webp';
import itoCover from '../assets/tests/covers/ito.webp';
import ocrCover from '../assets/tests/covers/ocr.webp';
import phq9Cover from '../assets/tests/covers/phq9.webp';
import gad7Cover from '../assets/tests/covers/gad7.webp';
import rsesCover from '../assets/tests/covers/rses.webp';
import pfqCover from '../assets/tests/covers/5pfq.webp';
import scl90Cover from '../assets/tests/covers/scl90.webp';
import evidenceIcon from '../assets/tasks/evidence.webp';
import pieIcon from '../assets/tasks/pie.webp';
import smerIcon from '../assets/tasks/smer.webp';
import activationIcon from '../assets/tasks/activation.webp';
import worryIcon from '../assets/tasks/worry.webp';
import shouldIcon from '../assets/tasks/should.webp';
import choiceIcon from '../assets/tasks/choice.webp';
import phraseIcon from '../assets/tasks/phrase.webp';
import secretIcon from '../assets/tasks/secret.webp';
import evidenceCover from '../assets/tasks/covers/evidence.webp';
import pieCover from '../assets/tasks/covers/pie.webp';
import smerCover from '../assets/tasks/covers/smer.webp';
import activationCover from '../assets/tasks/covers/activation.webp';
import worryCover from '../assets/tasks/covers/worry.webp';
import shouldCover from '../assets/tasks/covers/should.webp';
import choiceCover from '../assets/tasks/covers/choice.webp';
import phraseCover from '../assets/tasks/covers/phrase.webp';
import secretCover from '../assets/tasks/covers/secret.webp';
import compassionIcon from '../assets/tasks/self-compassion.webp';
import refusalIcon from '../assets/tasks/assertive-no.webp';
import experimentIcon from '../assets/tasks/good-enough.webp';
import compassionCover from '../assets/tasks/covers/self-compassion.webp';
import refusalCover from '../assets/tasks/covers/assertive-no.webp';
import experimentCover from '../assets/tasks/covers/good-enough.webp';

export type TestCategory = 'training' | 'svo';
export type TaskCategory = 'practice' | 'hospital';

// Начальные папки чипсов «Диагностики» (после «Все», «Избранное» и «Недавнее»); из них собираются папки, см. data/folders.ts
export const TEST_CATEGORIES: { id: TestCategory; label: string }[] = [
  { id: 'training', label: 'Тренинг' },
  { id: 'svo', label: 'СВО' },
];

export interface LibraryItem<C extends string = string> {
  /** Совпадает с id в журнале клиента (clientStore), если тест уже присылали */
  id: string;
  title: string;
  /** Короткое название теста (СМОЛ, BDI): в карточках его нет, но по нему ищут */
  abbr?: string;
  description: string;
  /** Короткое описание в «Диагностике» или «Заданиях». */
  catalogDescription?: string;
  /** Иллюстрация для крупной карточки в библиотеке. */
  catalogCover?: string;
  /** Исходное задание для пользовательской модификации, включая сохранённый результат. */
  variantBaseId?: string;
  /** Краткое описание задания для карточки в чате (две-три строки) */
  blurb?: string;
  icon: string;
  /** Фон аватарки: цвет палитры get-color.ru/pastel, без прозрачности */
  tint: string;
  /** Какой категории принадлежит тест. В макете не показано, распределение условное */
  categories: C[];
}

export interface LibraryTest extends LibraryItem<TestCategory> {
  /** Визуальный прототип использует исходную методику и собственный черновик. */
  prototypeOf?: LibraryTest;
}

// Библиотека всех тестов приложения; порядок как в макете
export const LIBRARY: LibraryTest[] = [
  { id: 'smol', title: 'Сокращённый многофакторный опросник личности', abbr: 'СМОЛ', description: 'Комплексная оценка личности', catalogDescription: 'Комплексная диагностика особенностей личности, эмоционального состояния и характера адаптации человека', catalogCover: smolCover, icon: smolIcon, tint: '#A8E4A0', categories: ['training', 'svo'] },
  { id: 'bhs', title: 'Шкала безнадежности А. Бека', abbr: 'BHS', description: 'Оценка ожиданий', catalogDescription: 'Оценка ожиданий: стремлений, планов и надежд на сохранение и продолжение жизни', catalogCover: bhsCover, icon: bhsIcon, tint: '#FFDB8B', categories: ['svo'] },
  { id: 'sq', title: 'Опросник Леонгарда-Шмишека', abbr: 'SQ', description: 'Выявление особенностей личности', catalogDescription: 'Комплексная диагностика характера с целью выявления особенностей и патологий личности', catalogCover: sqCover, icon: sqIcon, tint: '#FAD6A5', categories: ['training'] },
  { id: 'itt', title: 'Интегративный тест тревожности', abbr: 'ИТТ', description: 'Оценка тревожности', catalogDescription: 'Комплексная экспресс-диагностика тревожности на данный момент и за последнее время', catalogCover: ittCover, icon: ittIcon, tint: '#FCDD76', categories: ['training', 'svo'] },
  { id: 'bdi', title: 'Шкала депрессии А. Бека', abbr: 'BDI', description: 'Оценка депрессии', catalogDescription: 'Экспресс-диагностика общей степени депрессии и депрессивной симптоматики', catalogCover: bdiCover, icon: bdiIcon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'ito', title: 'Индивидуально-типологический опросник Л.Н. Собчик', abbr: 'ИТО', description: 'Типологическая оценка личности', catalogDescription: 'Типологическая диагностика реакций, особенностей поведения и характера с целью выявления свойств личности', catalogCover: itoCover, icon: itoIcon, tint: '#EDD19C', categories: ['training'] },
  { id: 'ocr', title: 'Опросник суицидального риска', abbr: 'ОСР', description: 'Для выявления суицидального риска', catalogDescription: 'Комплексная оценка риска осознанного и неосознанного самоповреждающего поведения и его предпосылок', catalogCover: ocrCover, icon: ocrIcon, tint: '#E6E6FA', categories: ['svo'] },
  { id: 'phq9', title: 'Опросник депрессивного состояния', abbr: 'PHQ-9', description: 'Для оценки депрессии', catalogDescription: 'Экспресс-диагностика депрессии', catalogCover: phq9Cover, icon: phq9Icon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'gad7', title: 'Опросник генерализованного тревожного расстройства', abbr: 'GAD-7', description: 'Оценка тревожности', catalogDescription: 'Экспресс-диагностика тревожности', catalogCover: gad7Cover, icon: gad7Icon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'rses', title: 'Шкала самоуважения М. Розенберга', abbr: 'RSES', description: 'Для исследования самооценки', catalogDescription: 'Диагностика самооценки и степени принятия себя', catalogCover: rsesCover, icon: rsesIcon, tint: '#AFEEEE', categories: ['training'] },
  { id: '5pfq', title: 'Пятифакторный опросник личности', abbr: '5PFQ', description: 'Оценка факторов личности', catalogDescription: 'Комплексная диагностика личности на основе пяти свойств характера с полярными проявлениями', catalogCover: pfqCover, icon: pfqIcon, tint: '#FFC1CC', categories: ['training'] },
  { id: 'scl90', title: 'Симптоматический опросник', abbr: 'SCL-90', description: 'Клиническая симптоматика', catalogDescription: 'Комплексная диагностика и оценка психологической и соматической симптоматики', catalogCover: scl90Cover, icon: scl90Icon, tint: '#FF9BAA', categories: ['svo'] },
];

export const SMOL_GLASS_ID = 'smol-glass';
export const WHITE_TESTS = LIBRARY.flatMap(test => test.id === 'smol'
  ? [test, { ...test, id: SMOL_GLASS_ID, title: 'СМОЛ · Стекло', abbr: 'Стекло', prototypeOf: test }]
  : [test]);

// ——— Избранное: сердечко на карточке включает и выключает элемент ———

/** Отдельное избранное для библиотеки (тестов, заданий): хранилище с подпиской для React */
function createFavorites(initial: string[]) {
  let favorites: ReadonlySet<string> = new Set(initial);
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return {
    use: (): ReadonlySet<string> => useSyncExternalStore(subscribe, () => favorites),
    toggle: (id: string) => {
      const next = new Set(favorites);
      if (!next.delete(id)) next.add(id);
      favorites = next;
      listeners.forEach((l) => l());
    },
    /** Добавить в избранное или убрать сразу несколько (выбор в списке) */
    setMany: (ids: string[], on: boolean) => {
      const next = new Set(favorites);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      favorites = next;
      listeners.forEach((l) => l());
    },
  };
}

const testFavorites = createFavorites(['smol', 'itt', 'bdi', 'ito', '5pfq', 'scl90']);
export const useFavorites = testFavorites.use;
export const toggleFavorite = testFavorites.toggle;
export const setFavorites = testFavorites.setMany;

// ——— Психологические задания ———

// Начальные папки чипсов «Заданий» (после «Все», «Избранное» и «Недавнее»)
export const TASK_CATEGORIES: { id: TaskCategory; label: string }[] = [
  { id: 'practice', label: 'Практика' },
  { id: 'hospital', label: 'Больница' },
];

export type LibraryTask = LibraryItem<TaskCategory>;

// Библиотека заданий; порядок как в макете, распределение по категориям условное
export const TASK_LIBRARY: LibraryTask[] = [
  { id: 'evidence', title: 'Поиск доказательств', description: 'Проверка беспокоящей мысли', catalogDescription: 'Коррекция мыслей автоматического характера с помощью когнитивного анализа', blurb: 'Проверьте одну беспокоящую мысль: оцените, насколько в неё верите, соберите факты за и против и составьте более точную формулировку.', catalogCover: evidenceCover, icon: evidenceIcon, tint: '#FFBCAD', categories: ['practice'] },
  { id: 'pie', title: 'Пирог ответственности', description: 'Оценка личной ответственности', catalogDescription: 'Коррекция вины и гиперответственности с помощью анализа предпосылок и факторов произошедшего события', blurb: 'Оцените свою ответственность за событие, распределите вклад других факторов и сравните оценку до и после разбора.', catalogCover: pieCover, icon: pieIcon, tint: '#9FE2BF', categories: ['practice'] },
  { id: 'smer', title: 'Дневник СМЭР', description: 'Анализ событий, мыслей, эмоций и реакций', catalogDescription: 'Психологическая коррекция с помощью анализа событий, мыслей, эмоций и реакций', blurb: 'Опишите событие, запишите мысли, оцените эмоции и отметьте, как вы отреагировали.', catalogCover: smerCover, icon: smerIcon, tint: '#FFB28B', categories: ['practice', 'hospital'] },
  { id: 'activation', title: 'Поведенческая активация', description: 'Повседневный распорядок', catalogDescription: 'Повышение повседневной активности при депрессии и выгорании с помощью плана дел', blurb: 'Составьте план посильных дел. Оцените настроение до и после каждого занятия.', catalogCover: activationCover, icon: activationIcon, tint: '#FFBCAD', categories: ['hospital'] },
  { id: 'worry', title: 'Отложенное беспокойство', description: 'Ведение дневника тревоги', catalogDescription: 'Работа с фоновой тревогой через записи и разбор мыслей в назначенное время', blurb: 'Запишите то, что вас тревожит. В назначенное время перечитайте запись и решите, что можно сделать.', catalogCover: worryCover, icon: worryIcon, tint: '#C6DF90', categories: ['hospital'] },
  { id: 'should', title: 'Что я должен?', description: 'Личные требования и ожидания', catalogDescription: 'Выявление долженствований и материала для анализа личных правил', blurb: 'Закончите десять фраз и отметьте, какие правила и ожидания повторяются.', catalogCover: shouldCover, icon: shouldIcon, tint: '#FCE883', categories: ['practice'] },
  { id: 'choice', title: 'Выбор без правильного ответа', description: 'Личные желания и решения', catalogDescription: 'Выявление желаний и мотивов с помощью отказа от долженствований и категоричной оценки', blurb: 'Запишите три решения, которые важны именно для вас. Что бы вы хотели изменить в ближайшее время?', catalogCover: choiceCover, icon: choiceIcon, tint: '#E6E6FA', categories: ['practice'] },
  { id: 'phrase', title: 'Фраза из детства', description: 'Ассоциации с фразой из детства', catalogDescription: 'Исследование воспоминаний из детства с помощью анализа ассоциаций', blurb: 'Запишите знакомые слова из детства и отметьте связанные с ними мысли и переживания.', catalogCover: phraseCover, icon: phraseIcon, tint: '#FFE4C4', categories: ['practice'] },
  { id: 'secret', title: 'Выбор втайне', description: 'Желания на ближайшие семь дней', catalogDescription: 'Выявление желаний и мотивов через мысленный отказ от внешней оценки', blurb: 'Представьте, что решение останется в тайне. Что бы вы сделали для себя?', catalogCover: secretCover, icon: secretIcon, tint: '#E6EDF8', categories: ['practice'] },
  { id: 'self-compassion', title: 'Письмо себе', description: 'Слова поддержки после сложного события', catalogDescription: 'Снижение самокритики с помощью письма с теплом и вниманием к себе', blurb: 'Опишите сложный эпизод и напишите себе несколько слов поддержки.', catalogCover: compassionCover, icon: compassionIcon, tint: '#F3D0B9', categories: ['practice'] },
  { id: 'assertive-no', title: 'Спокойный отказ', description: 'Репетиция спокойного отказа', catalogDescription: 'Развитие навыка отказа и обозначения личной границы', blurb: 'Подберите спокойный ответ на запрос. Предложите вариант ответа, если собеседник спросит снова.', catalogCover: refusalCover, icon: refusalIcon, tint: '#CCDCE4', categories: ['practice'] },
  { id: 'good-enough', title: 'Достаточно хорошо', description: 'Проверка строгого правила', catalogDescription: 'Проверка перфекционистских ожиданий с помощью поведенческого эксперимента', blurb: 'Запишите прогноз, измените одно действие и сравните ожидание с тем, что произошло.', catalogCover: experimentCover, icon: experimentIcon, tint: '#DECDAC', categories: ['practice'] },
];

/** Варианты доступны по ID для бланков, назначений и результатов. В списках библиотеки используется TASK_LIBRARY. */
export function findLibraryTask(id?: string, snapshot?: TaskVariant): LibraryTask | undefined {
  const task = TASK_LIBRARY.find((item) => item.id === id);
  if (task || !id) return task;
  const variant = snapshot ?? getTaskVariant(id);
  if (!variant) return undefined;
  const source = TASK_LIBRARY.find((item) => item.id === variant.baseId);
  if (!source) return undefined;
  const description = variant.cardDescription || variant.description;
  return { ...source, id, variantBaseId: variant.baseId, title: variant.title, description, catalogDescription: description, blurb: description };
}

const taskFavorites = createFavorites(['pie', 'activation', 'worry', 'should', 'secret']);
export const useTaskFavorites = taskFavorites.use;
export const toggleTaskFavorite = taskFavorites.toggle;
export const setTaskFavorites = taskFavorites.setMany;

// ——— Закреплённые: идут в списке первыми (тесты и задания закрепляются отдельно) ———
const testPinned = createFavorites([]);
export const usePinned = testPinned.use;
export const setPinned = testPinned.setMany;
const taskPinned = createFavorites([]);
export const useTaskPinned = taskPinned.use;
export const setTaskPinned = taskPinned.setMany;
