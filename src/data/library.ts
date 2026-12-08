import { useSyncExternalStore } from 'react';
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
  /** Краткое описание задания для карточки в чате (две-три строки) */
  blurb?: string;
  icon: string;
  /** Фон аватарки: цвет палитры get-color.ru/pastel, без прозрачности */
  tint: string;
  /** Какой категории принадлежит тест. В макете не показано, распределение условное */
  categories: C[];
}

export type LibraryTest = LibraryItem<TestCategory>;

// Библиотека всех тестов приложения; порядок как в макете
export const LIBRARY: LibraryTest[] = [
  { id: 'smol', title: 'Сокращённый многофакторный опросник личности', abbr: 'СМОЛ', description: 'Для комплексной оценки личности', catalogDescription: 'Комплексная диагностика особенностей личности, эмоционального состояния и характера адаптации человека', catalogCover: smolCover, icon: smolIcon, tint: '#A8E4A0', categories: ['training', 'svo'] },
  { id: 'bhs', title: 'Шкала безнадежности А. Бека', abbr: 'BHS', description: 'Для оценки ожиданий', catalogDescription: 'Оценка ожиданий: стремлений, планов и надежд на сохранение и продолжение жизни', catalogCover: bhsCover, icon: bhsIcon, tint: '#FFDB8B', categories: ['svo'] },
  { id: 'sq', title: 'Опросник Леонгарда-Шмишека', abbr: 'SQ', description: 'Для выявления особенностей личности', catalogDescription: 'Комплексная диагностика характера с целью выявления особенностей и патологий личности', catalogCover: sqCover, icon: sqIcon, tint: '#FAD6A5', categories: ['training'] },
  { id: 'itt', title: 'Интегративный тест тревожности', abbr: 'ИТТ', description: 'Для оценки тревожности', catalogDescription: 'Комплексная экспресс-диагностика тревожности на данный момент и за последнее время', catalogCover: ittCover, icon: ittIcon, tint: '#FCDD76', categories: ['training', 'svo'] },
  { id: 'bdi', title: 'Шкала депрессии А. Бека', abbr: 'BDI', description: 'Для оценки депрессии', catalogDescription: 'Экспресс-диагностика общей степени депрессии и депрессивной симптоматики', catalogCover: bdiCover, icon: bdiIcon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'ito', title: 'Индивидуально-типологический опросник Л.Н. Собчик', abbr: 'ИТО', description: 'Для типологической оценки личности', catalogDescription: 'Типологическая диагностика реакций, особенностей поведения и характера с целью выявления свойств личности', catalogCover: itoCover, icon: itoIcon, tint: '#EDD19C', categories: ['training'] },
  { id: 'ocr', title: 'Опросник суицидального риска', abbr: 'ОСР', description: 'Для выявления суицидального риска', catalogDescription: 'Комплексная оценка риска осознанного и неосознанного самоповреждающего поведения и его предпосылок', catalogCover: ocrCover, icon: ocrIcon, tint: '#E6E6FA', categories: ['svo'] },
  { id: 'phq9', title: 'Опросник депрессивного состояния', abbr: 'PHQ-9', description: 'Для оценки депрессии', catalogDescription: 'Экспресс-диагностика депрессии', catalogCover: phq9Cover, icon: phq9Icon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'gad7', title: 'Опросник генерализованного тревожного расстройства', abbr: 'GAD-7', description: 'Для оценки тревожности', catalogDescription: 'Экспресс-диагностика тревожности', catalogCover: gad7Cover, icon: gad7Icon, tint: '#FFBCAD', categories: ['svo'] },
  { id: 'rses', title: 'Шкала самоуважения М. Розенберга', abbr: 'RSES', description: 'Для исследования самооценки', catalogDescription: 'Диагностика самооценки и степени принятия себя', catalogCover: rsesCover, icon: rsesIcon, tint: '#AFEEEE', categories: ['training'] },
  { id: '5pfq', title: 'Пятифакторный опросник личности', abbr: '5PFQ', description: 'Для оценки факторов личности', catalogDescription: 'Комплексная диагностика личности на основе пяти свойств характера с полярными проявлениями', catalogCover: pfqCover, icon: pfqIcon, tint: '#FFC1CC', categories: ['training'] },
  { id: 'scl90', title: 'Симптоматический опросник', abbr: 'SCL-90', description: 'Для оценки клинической симптоматики', catalogDescription: 'Комплексная диагностика и оценка психологической и соматической симптоматики', catalogCover: scl90Cover, icon: scl90Icon, tint: '#FF9BAA', categories: ['svo'] },
];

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
  { id: 'smer', title: 'Дневник СМЭР', description: 'Связь событий, мыслей, эмоций и реакций', catalogDescription: 'Опишите событие, запишите мысли, оцените каждую эмоцию и отметьте, как вы отреагировали.', blurb: 'Запишите событие, мысли и реакции, назовите эмоции и оцените каждую. Дневник помогает заметить, как они связаны.', catalogCover: smerCover, icon: smerIcon, tint: '#FFB28B', categories: ['practice', 'hospital'] },
  { id: 'activation', title: 'Поведенческая активация', description: 'План небольших занятий', catalogDescription: 'Выберите посильные дела и отметьте, что происходит с настроением до и после каждого.', blurb: 'Запланируйте небольшие дела. Оцените настроение до и после каждого, а затем отметьте удовольствие и значимость.', catalogCover: activationCover, icon: activationIcon, tint: '#FFBCAD', categories: ['hospital'] },
  { id: 'worry', title: 'Отложенное беспокойство', description: 'Время для тревожных мыслей', catalogDescription: 'Запишите беспокойство и вернитесь к нему в выбранное время, чтобы решить, что можно сделать.', blurb: 'Запишите тревожную мысль и оцените тревогу. В отведённое время вернитесь к записи и решите, что можете сделать.', catalogCover: worryCover, icon: worryIcon, tint: '#C6DF90', categories: ['hospital'] },
  { id: 'should', title: 'Что я должен?', description: 'Внутренние требования и ожидания', catalogDescription: 'Закончите десять предложений, чтобы заметить требования к себе, запреты и ожидания, которые вы связываете с другими.', blurb: 'Продолжите десять фраз с началами «Я должен…», «От меня ждут…» или «Мне нельзя…» и заметьте, какие требования повторяются.', catalogCover: shouldCover, icon: shouldIcon, tint: '#FCE883', categories: ['practice'] },
  { id: 'choice', title: 'Выбор без правильного ответа', description: 'Что хочется выбрать для себя', catalogDescription: 'Запишите три решения, которые вам хотелось бы принять, по одному на каждом шаге.', blurb: 'Запишите три решения, которые хотели бы принять в ближайшее время. Можно рассмотреть их как идеи и пока не брать обязательств.', catalogCover: choiceCover, icon: choiceIcon, tint: '#E6E6FA', categories: ['practice'] },
  { id: 'phrase', title: 'Фраза, которую я запомнил', description: 'Воспоминание о фразе из детства', catalogDescription: 'Вспомните знакомую фразу из детства и запишите образы, мысли или чувства, которые она вызывает.', blurb: 'Запишите фразу, которую часто слышали в детстве, и опишите воспоминания, чувства или образы, которые она вызывает.', catalogCover: phraseCover, icon: phraseIcon, tint: '#FFE4C4', categories: ['practice'] },
  { id: 'secret', title: 'Если никто не узнает', description: 'Желания на ближайшую неделю', catalogDescription: 'Представьте, что никто не узнает о вашем выборе. Что бы вы сделали для себя на ближайшей неделе?', blurb: 'Представьте неделю, в которой ваш выбор остаётся только вашим. Напишите, что вам хотелось бы сделать для себя.', catalogCover: secretCover, icon: secretIcon, tint: '#E6EDF8', categories: ['practice'] },
  { id: 'self-compassion', title: 'Письмо себе с сочувствием', description: 'Слова поддержки после трудной ситуации', catalogDescription: 'Вспомните, за что вы себя критикуете, напишите себе короткое письмо и выберите, как поддержать себя.', blurb: 'Опишите недавнюю трудную ситуацию, напишите себе слова поддержки и выберите фразу или действие, к которому сможете вернуться.', catalogCover: compassionCover, icon: compassionIcon, tint: '#F3D0B9', categories: ['practice'] },
  { id: 'assertive-no', title: 'Спокойный отказ', description: 'Репетиция уважительного отказа', catalogDescription: 'Подготовьте короткий отказ и ещё одну фразу на случай, если собеседник попросит передумать.', blurb: 'Выберите повседневную просьбу, сформулируйте отказ своими словами и подготовьте ответ на повторную просьбу.', catalogCover: refusalCover, icon: refusalIcon, tint: '#CCDCE4', categories: ['practice'] },
  { id: 'good-enough', title: 'Достаточно хорошо', description: 'Проверка строгого правила', catalogDescription: 'Попробуйте немного смягчить строгое правило в обычном деле и сравните результат с прогнозом.', blurb: 'Запишите прогноз, измените одно действие в небольшом деле и сравните ожидание с тем, что действительно произошло.', catalogCover: experimentCover, icon: experimentIcon, tint: '#DECDAC', categories: ['practice'] },
];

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
