import type { LibraryItem, LibraryTest } from './library';
import { testSettings } from './testSettings';
import { topicsOf } from './topics';
import { getTaskVariant } from './taskVariants';

/*
 * Сведения о тестах и заданиях для поиска и фильтров: что материал оценивает, как долго длится, какой у него результат.
 *
 * У тестов длительность, возраст и шкалы берутся из настроек теста (testSettings.ts), у заданий тексты
 * лежат в тяжёлом taskContent.ts, который список не подключает, поэтому их краткие сведения записаны здесь, а соответствие
 * проверяет scripts/test-library.mjs. Что материал оценивает (области) и к какому подходу относится — решение автора каталога.
 *
 * Новый материал попадает в поиск сам: название, описание и темы уже есть. Чтобы он появился ещё и в фильтрах, нужна запись
 * в TEST_META или TASK_META; без неё его можно найти по словам, а в фильтрах он стоит в пункте «Не указано».
 */

export type Kind = 'test' | 'task';

export interface Option {
  id: string;
  label: string;
  /** Понятия поиска, которые подразумевает пункт (см. libraryConcepts.ts) */
  concepts?: string[];
}

export interface FacetDef {
  id: string;
  label: string;
  options: Option[];
  /** Пункты строятся из данных (возраст): каждое найденное значение — свой пункт */
  dynamic?: boolean;
  labelOf?: (value: string) => string;
}

/** Пункт «Не указано»: у материала нет сведений для этого фильтра */
export const NONE = 'none';

// ——— Пункты фильтров ———

const TEST_DOMAINS: Option[] = [
  { id: 'depression', label: 'Депрессия', concepts: ['depression'] },
  { id: 'anxiety', label: 'Тревога', concepts: ['anxiety'] },
  { id: 'suicide', label: 'Суицидальный риск', concepts: ['suicide'] },
  { id: 'personality', label: 'Личность и характер', concepts: ['personality'] },
  { id: 'selfesteem', label: 'Самооценка', concepts: ['selfesteem'] },
  { id: 'symptoms', label: 'Общая симптоматика', concepts: ['symptoms'] },
];

const TASK_DOMAINS: Option[] = [
  { id: 'anxiety', label: 'Тревога', concepts: ['anxiety'] },
  { id: 'mood', label: 'Депрессия и выгорание', concepts: ['depression', 'burnout', 'activity'] },
  { id: 'guilt', label: 'Вина и ответственность', concepts: ['guilt'] },
  { id: 'thoughts', label: 'Автоматические мысли', concepts: ['thoughts'] },
  { id: 'values', label: 'Ценности и желания', concepts: ['values'] },
  { id: 'selfcompassion', label: 'Самокритика и поддержка' },
  { id: 'communication', label: 'Общение и границы' },
];

export const APPROACHES: Option[] = [
  { id: 'cbt', label: 'КПТ' },
  { id: 'act', label: 'ACT' },
  { id: 'schema', label: 'Схема-терапия' },
  { id: 'crisis', label: 'Кризисная помощь' },
  { id: 'psychoanalysis', label: 'Психоанализ' },
  { id: 'psychodynamic', label: 'Психодинамика' },
  { id: 'cft', label: 'CFT' },
];

const TEST_RESULTS: Option[] = [
  { id: 'score', label: 'Шкала' },
  { id: 'profile', label: 'Таблица' },
];

const TASK_SHAPES: Option[] = [
  { id: 'short', label: 'Короткий ответ' },
  { id: 'steps', label: 'Пошаговое' },
  { id: 'diary', label: 'Дневник' },
];

const TIMES: Option[] = [
  { id: 'fast', label: 'До 5 мин.' },
  { id: 'mid', label: '5-15 мин.' },
  { id: 'long', label: 'Больше 15 мин.' },
];

/** До 5 минут / до 15 / дольше: по верхней границе времени */
const timeOf = (minutes?: [number, number]): string[] => (minutes ? [minutes[1] <= 5 ? 'fast' : minutes[1] <= 15 ? 'mid' : 'long'] : []);

const ageLabel = (value: string) => `От ${value} лет`;

export const FACETS: Record<Kind, FacetDef[]> = {
  test: [
    { id: 'domain', label: 'Что оценивает', options: TEST_DOMAINS },
    { id: 'time', label: 'Время прохождения', options: TIMES },
    { id: 'questions', label: 'Количество вопросов', options: [
      { id: 'short', label: 'До 10 вопросов' },
      { id: 'medium', label: '11–30 вопросов' },
      { id: 'long', label: 'Более 30 вопросов' },
    ] },
    { id: 'form', label: 'Форма бланка', options: [
      { id: 'common', label: 'Единая' },
      { id: 'separate', label: 'Мужская и женская' },
    ] },
    { id: 'result', label: 'Итог тестирования', options: TEST_RESULTS },
    { id: 'extra', label: 'Дополнительные шкалы', options: [
      { id: 'with', label: 'С дополнительными шкалами' },
      { id: 'without', label: 'Без дополнительных шкал' },
    ] },
    { id: 'age', label: 'Возраст клиента', options: [], dynamic: true, labelOf: ageLabel },
  ],
  task: [
    { id: 'domain', label: 'С чем работает', options: TASK_DOMAINS },
    { id: 'approach', label: 'Подход', options: APPROACHES },
    { id: 'shape', label: 'Формат', options: TASK_SHAPES },
    { id: 'time', label: 'Время выполнения', options: TIMES },
    { id: 'difficulty', label: 'Сложность', options: [
      { id: 'easy', label: 'Простое' },
      { id: 'medium', label: 'Среднее' },
      { id: 'advanced', label: 'Сложное' },
    ] },
    { id: 'stage', label: 'Этап терапии', options: [
      { id: 'intro', label: 'Знакомство' },
      { id: 'assessment', label: 'Диагностика' },
      { id: 'work', label: 'Основная работа' },
      { id: 'practice', label: 'Закрепление' },
    ] },
    { id: 'place', label: 'Место выполнения', options: [
      { id: 'session', label: 'На сессии' },
      { id: 'alone', label: 'Самостоятельно' },
      { id: 'together', label: 'Со специалистом' },
    ] },
    { id: 'frequency', label: 'Периодичность', options: [
      { id: 'once', label: 'Однократное' },
      { id: 'repeat', label: 'Постоянное' },
      { id: 'journal', label: 'Дневник' },
    ] },
    { id: 'goal', label: 'Цель', options: [
      { id: 'awareness', label: 'Осознание' },
      { id: 'analysis', label: 'Анализ' },
      { id: 'change', label: 'Коррекция' },
      { id: 'skills', label: 'Развитие навыков' },
    ] },
    { id: 'authorship', label: 'Авторство', options: [
      { id: 'standard', label: 'Без своих вариантов' },
      { id: 'custom', label: 'С моими вариантами' },
    ] },
    { id: 'age', label: 'Возраст клиента', options: [], dynamic: true, labelOf: ageLabel },
  ],
};

// ——— Записанное вручную ———

interface TestMeta {
  domains: string[];
  /** Другие названия: по ним ищут, но в карточке их нет */
  aliases: string[];
}

const TEST_META: Record<string, TestMeta> = {
  smol: { domains: ['personality', 'symptoms'], aliases: ['СМИЛ', 'MMPI', 'ММПИ', 'Мини-мульт', 'Миннесотский опросник', 'Зайцев'] },
  bhs: { domains: ['depression', 'suicide'], aliases: ['Шкала безнадежности', 'Бек', 'Hopelessness Scale'] },
  sq: { domains: ['personality'], aliases: ['Леонгард', 'Шмишек', 'Акцентуации характера', 'Акцентуированные личности'] },
  itt: { domains: ['anxiety'], aliases: ['Бехтерев', 'Экспресс-диагностика тревожности'] },
  bdi: { domains: ['depression'], aliases: ['BDI-I', 'Шкала Бека', 'Бек', 'Beck Depression Inventory', 'Инвентарь депрессии'] },
  ito: { domains: ['personality'], aliases: ['Собчик', 'Индивидуально-типологический опросник'] },
  ocr: { domains: ['suicide'], aliases: ['OSR', 'OCR', 'Шмелев', 'Разуваева'] },
  phq9: { domains: ['depression'], aliases: ['PHQ9', 'Patient Health Questionnaire', 'Скрининг депрессии'] },
  gad7: { domains: ['anxiety'], aliases: ['GAD7', 'Generalized Anxiety Disorder', 'ГТР', 'Скрининг тревоги'] },
  rses: { domains: ['selfesteem'], aliases: ['Розенберг', 'Rosenberg', 'Самоуважение'] },
  '5pfq': { domains: ['personality'], aliases: ['Big Five', 'Большая пятерка', 'Пять факторов', 'FFM'] },
  scl90: { domains: ['symptoms'], aliases: ['SCL90', 'SCL-90-R', 'Дерогатис', 'Derogatis', 'Симптоматический опросник'] },
};

interface TaskMeta {
  domains: string[];
  approaches: string[];
  /** short — один короткий ответ; steps — несколько шагов с оценками; diary — повторяющиеся записи */
  shape: 'short' | 'steps' | 'diary';
  /** Диапазон для фильтров по времени выполнения */
  minutes: [number, number];
  /** Время так, как оно написано в настройках задания */
  duration: string;
  ageFrom: number;
  difficulty: string;
  stage: string[];
  place: string[];
  frequency: string;
  goal: string[];
  phrases: string[];
  aliases: string[];
}

export const TASK_META: Record<string, TaskMeta> = {
  evidence: {
    domains: ['thoughts'],
    approaches: ['cbt'],
    shape: 'steps',
    minutes: [15, 20],
    duration: '15–20 мин.',
    ageFrom: 16,
    difficulty: 'advanced',
    stage: ['work'],
    place: ['session', 'together'],
    frequency: 'repeat',
    goal: ['analysis', 'change'],
    phrases: [
      'Я недостаточно хорош',
      'Я недостаточно хороша',
      'Мне кажется, что я не справлюсь',
      'Страх ошибки',
      'Я всё делаю неправильно',
      'Негативные мысли',
      'Катастрофизация',
      'Тревожные мысли',
    ],
    aliases: ['Судебный процесс', 'Проверка мыслей', 'Когнитивная реструктуризация', 'Доказательства за и против'],
  },
  pie: {
    domains: ['guilt'],
    approaches: ['cbt'],
    shape: 'steps',
    minutes: [10, 15],
    duration: '10–15 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['work'],
    place: ['session', 'together'],
    frequency: 'once',
    goal: ['analysis', 'change'],
    phrases: [
      'Виноват только я',
      'Во всём виновата я',
      'Я должен был это предотвратить',
      'Чувство вины',
      'Самообвинение',
      'Гиперответственность',
    ],
    aliases: ['Круг ответственности', 'Responsibility pie', 'Пирог вины'],
  },
  smer: {
    domains: ['thoughts'],
    approaches: ['cbt'],
    shape: 'diary',
    minutes: [5, 7],
    duration: '5–7 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['assessment', 'work'],
    place: ['alone', 'together'],
    frequency: 'journal',
    goal: ['awareness', 'analysis'],
    phrases: [
      'Не понимаю, что я чувствую',
      'Почему я так реагирую',
      'Перепады настроения',
      'Реакции тела',
      'Как мысли влияют на эмоции',
      'Триггеры',
    ],
    aliases: ['Ситуация мысль эмоция реакция', 'Дневник мыслей', 'Дневник эмоций'],
  },
  activation: {
    domains: ['mood'],
    approaches: ['cbt'],
    shape: 'diary',
    minutes: [3, 5],
    duration: '3–5 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['work', 'practice'],
    place: ['alone'],
    frequency: 'journal',
    goal: ['change', 'skills'],
    phrases: [
      'Нет сил',
      'Ничего не хочется',
      'Не могу начать',
      'Всё откладываю на потом',
      'Прокрастинация',
      'Потеря интереса',
      'Апатия',
      'Выгорание',
    ],
    aliases: ['Планирование дел', 'Расписание активности', 'Behavioral activation', 'План приятных дел'],
  },
  worry: {
    domains: ['anxiety'],
    approaches: ['cbt'],
    shape: 'diary',
    minutes: [3, 5],
    duration: '3–5 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['work', 'practice'],
    place: ['alone'],
    frequency: 'journal',
    goal: ['skills'],
    phrases: [
      'А вдруг что-то случится',
      'Не могу перестать беспокоиться',
      'Постоянно накручиваю себя',
      'Тревога о будущем',
      'Мысли по кругу',
      'Как отложить тревогу',
    ],
    aliases: ['Время для беспокойства', 'Worry time', 'Откладывание тревоги'],
  },
  should: {
    domains: ['thoughts'],
    approaches: ['cbt'],
    shape: 'short',
    minutes: [5, 10],
    duration: '5–10 мин.',
    ageFrom: 16,
    difficulty: 'easy',
    stage: ['assessment', 'work'],
    place: ['session', 'alone'],
    frequency: 'once',
    goal: ['awareness', 'analysis'],
    phrases: [
      'Я должен всё успевать',
      'Я обязана быть идеальной',
      'Нельзя ошибаться',
      'Надо всегда быть сильным',
      'Жёсткие правила',
      'Требования к себе',
    ],
    aliases: ['Долженствования', 'Я должен', 'Эллис'],
  },
  choice: {
    domains: ['values'],
    approaches: ['act'],
    shape: 'short',
    minutes: [5, 10],
    duration: '5–10 мин.',
    ageFrom: 16,
    difficulty: 'easy',
    stage: ['intro', 'work'],
    place: ['session', 'alone'],
    frequency: 'once',
    goal: ['awareness'],
    phrases: [
      'Боюсь сделать неправильный выбор',
      'Не могу решиться',
      'Как понять, чего я хочу',
      'Сомнения перед выбором',
      'Конфликт ценностей',
      'Поиск единственно верного решения',
    ],
    aliases: ['Принятие решений', 'Неопределенность', 'Прояснение ценностей'],
  },
  phrase: {
    domains: ['thoughts'],
    approaches: ['schema', 'psychodynamic'],
    shape: 'short',
    minutes: [5, 10],
    duration: '5–10 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['assessment', 'work'],
    place: ['session', 'together'],
    frequency: 'once',
    goal: ['awareness', 'analysis'],
    phrases: [
      'В детстве мне говорили',
      'Голос родителей',
      'Слова, которые меня задели',
      'Семейные установки',
      'Критика в детстве',
      'Родительские запреты',
    ],
    aliases: ['Фраза, которую я запомнил', 'Детские фразы', 'Родительские послания', 'Ранние убеждения'],
  },
  secret: {
    domains: ['values'],
    approaches: ['act'],
    shape: 'short',
    minutes: [3, 5],
    duration: '3–5 мин.',
    ageFrom: 16,
    difficulty: 'easy',
    stage: ['intro', 'assessment'],
    place: ['session', 'alone'],
    frequency: 'once',
    goal: ['awareness'],
    phrases: [
      'Что обо мне подумают',
      'Боюсь осуждения',
      'Завишу от чужого мнения',
      'Мне важно одобрение',
      'Скрытые желания',
      'Ожидания окружающих',
    ],
    aliases: ['Если никто не узнает', 'Если бы никто не узнал', 'Тайные желания', 'Свобода выбора'],
  },
  'self-compassion': {
    domains: ['selfcompassion'],
    approaches: ['cft'],
    shape: 'short',
    minutes: [8, 12],
    duration: '8–12 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['work', 'practice'],
    place: ['session', 'alone'],
    frequency: 'repeat',
    goal: ['change', 'skills'],
    phrases: [
      'Я слишком строг к себе',
      'Я постоянно себя ругаю',
      'Как поддержать себя',
      'Внутренний критик',
      'Самокритика',
      'Стыд за ошибку',
    ],
    aliases: ['Письмо с теплом к себе', 'Письмо себе с сочувствием', 'Самосострадание', 'Сочувственное письмо', 'Письмо поддержки', 'Самокритика'],
  },
  'assertive-no': {
    domains: ['communication'],
    approaches: ['cbt'],
    shape: 'steps',
    minutes: [5, 10],
    duration: '5–10 мин.',
    ageFrom: 16,
    difficulty: 'medium',
    stage: ['work', 'practice'],
    place: ['session', 'alone', 'together'],
    frequency: 'repeat',
    goal: ['skills'],
    phrases: [
      'Не могу сказать нет',
      'Боюсь обидеть отказом',
      'Мне трудно отказать',
      'Соглашаюсь против воли',
      'Как отстоять границы',
      'Страх конфликта',
    ],
    aliases: ['Как сказать нет', 'Уверенный отказ', 'Ассертивность', 'Личные границы'],
  },
  'good-enough': {
    domains: ['thoughts'],
    approaches: ['cbt'],
    shape: 'steps',
    minutes: [10, 15],
    duration: '10–15 мин.',
    ageFrom: 16,
    difficulty: 'advanced',
    stage: ['work', 'practice'],
    place: ['alone', 'together'],
    frequency: 'repeat',
    goal: ['change', 'skills'],
    phrases: [
      'Либо идеально, либо никак',
      'Боюсь ошибиться',
      'Не могу закончить работу',
      'Всё перепроверяю',
      'Страх несовершенства',
      'Перфекционизм',
    ],
    aliases: ['Поведенческий эксперимент', 'Перфекционизм', 'Проверка прогноза', 'Завышенные стандарты'],
  },
};

/** Полные названия подходов для карточки задания в чате (в фильтрах они короче: КПТ, ACT) */
const APPROACH_NAMES: Record<string, string> = {
  cbt: 'Когнитивно-поведенческая терапия',
  act: 'Терапия принятия и ответственности',
  schema: 'Схема-терапия',
  psychodynamic: 'Психодинамический подход',
  cft: 'Терапия, сфокусированная на сострадании',
};

/** Основной подход задания: первый в его сведениях */
export function taskApproachName(id: string): string | undefined {
  const first = TASK_META[getTaskVariant(id)?.baseId ?? id]?.approaches[0];
  return first ? APPROACH_NAMES[first] : undefined;
}

export function taskApproachLabel(id: string): string | undefined {
  return APPROACHES.find((approach) => approach.id === TASK_META[getTaskVariant(id)?.baseId ?? id]?.approaches[0])?.label;
}

// ——— Сведения о материале ———

export interface Described {
  /** Значения фильтров: идентификатор фильтра → идентификаторы пунктов; пусто — не указано */
  facets: Record<string, string[]>;
  /** Строка под описанием в карточке; сейчас пустая и у тестов, и у заданий: формат, подход, время и вопросы в карточках не пишутся (они в настройках и фильтрах) */
  line: string[];
  /** Сколько времени занимает: для сортировки по длительности */
  minutes?: [number, number];
  phrases?: string[];
  aliases: string[];
  topics: string[];
  scales: string[];
  /** Подписи областей, подходов и формата для поиска */
  domains: string[];
  approaches: string[];
  format?: string;
  /** Понятия, которые материал называет явно (области) */
  concepts: string[];
}

const labelOf = (list: Option[], ids: string[]) => ids.map((id) => list.find((o) => o.id === id)?.label).filter((l): l is string => !!l);

function conceptsOf(list: Option[], ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => list.find((o) => o.id === id)?.concepts ?? []))];
}

/** «15–20 мин.» → [15, 20]; «5 мин.» → [5, 5] */
function parseMinutes(text?: string): [number, number] | undefined {
  const m = text?.match(/(\d+)(?:\s*[–—-]\s*(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : undefined;
}

/** «16+» → 16 */
export function parseAge(text?: string): number | undefined {
  const m = text?.match(/(\d+)\s*\+/);
  return m ? Number(m[1]) : undefined;
}

function describeTest(entry: LibraryTest): Described {
  const item = entry.prototypeOf ?? entry;
  const meta = TEST_META[item.id];
  const s = testSettings(item);
  const minutes = parseMinutes(s.duration);
  const ageFrom = parseAge(s.age);
  const scales = [...(s.scales?.main ?? []), ...(s.scales?.extra ?? [])];
  const mainCount = s.scales?.main.length ?? 0;
  const result = mainCount === 0 ? [] : [mainCount === 1 ? 'score' : 'profile'];
  const domains = meta?.domains ?? [];

  return {
    facets: {
      domain: domains, time: timeOf(minutes), result, age: ageFrom ? [String(ageFrom)] : [],
      questions: s.questions ? [s.questions <= 10 ? 'short' : s.questions <= 30 ? 'medium' : 'long'] : [],
      form: s.forms?.length ? [s.forms.length === 1 ? 'common' : 'separate'] : [],
      extra: s.scales ? [s.scales.extra.length ? 'with' : 'without'] : [],
    },
    line: [],
    minutes,
    aliases: meta?.aliases ?? [],
    topics: topicsOf(item.id),
    scales,
    domains: labelOf(TEST_DOMAINS, domains),
    approaches: [],
    format: result.length ? labelOf(TEST_RESULTS, result)[0] : undefined,
    concepts: conceptsOf(TEST_DOMAINS, domains),
  };
}

function describeTask(item: LibraryItem): Described {
  const sourceId = getTaskVariant(item.id)?.baseId;
  const meta = TASK_META[sourceId ?? item.id];
  if (!meta) {
    return { facets: { domain: [], approach: [], shape: [], time: [], age: [] }, line: [], aliases: [], topics: topicsOf(item.id), scales: [], domains: [], approaches: [], concepts: [] };
  }
  const approaches = labelOf(APPROACHES, meta.approaches);
  const shape = labelOf(TASK_SHAPES, [meta.shape])[0];
  return {
    facets: {
      domain: meta.domains, approach: meta.approaches, shape: [meta.shape], time: timeOf(meta.minutes), age: [String(meta.ageFrom)],
      difficulty: [meta.difficulty], stage: meta.stage, place: meta.place, frequency: [meta.frequency], goal: meta.goal,
      authorship: ['standard'],
    },
    line: [],
    minutes: meta.minutes,
    phrases: sourceId ? [] : meta.phrases,
    aliases: sourceId ? [] : meta.aliases,
    topics: topicsOf(sourceId ?? item.id),
    scales: [],
    domains: labelOf(TASK_DOMAINS, meta.domains),
    approaches,
    format: shape,
    concepts: conceptsOf(TASK_DOMAINS, meta.domains),
  };
}

export function describe(kind: Kind, item: LibraryItem): Described {
  return kind === 'test' ? describeTest(item as LibraryTest) : describeTask(item);
}
