import { JOURNAL_FORM, type TaskField, type TaskValues } from '../../data/taskValues';

export const MALE = 'Мужская';
export const FEMALE = 'Женская';

export const STATE = ['Очень плохо', 'Скорее плохо', 'Нейтрально', 'Скорее хорошо', 'Очень хорошо'];
export const COMPLETION = {
  state: STATE,
  stateTitle: 'Оценка состояния',
  stateHint: 'Оцените свои эмоции и переживания после выполнения задания.',
  commentHint: 'Что вы заметили во время выполнения задания? Вы можете поделиться наблюдением или вопросом со своим специалистом.',
};

export const text = (id: string, label: string, extra: Partial<Extract<TaskField, { kind: 'text' }>> = {}): TaskField => ({ kind: 'text', id, label, ...extra });

// ——— Задания с записями: число записей, дел или беспокойств выбирается в настройках как «форма бланка» ———

/** Сколько записей просит психолог: форма бланка у этих заданий — число («3») */
export const countOf = (form: string): number => form === JOURNAL_FORM ? 1 : Number.parseInt(form, 10) || 3;
export const COUNTS = ['1', '2', '3', '5', '7'];
/** Сколько всего записей клиент может сделать, если захочет больше */
export const MAX_ENTRIES = 7;
export const COUNT_HINT = `Столько записей изначально в бланке. Максимальное количество — ${MAX_ENTRIES}`;

/** Пример для каждого числа записей: берутся первые записи из набора, остальное в примере общее */
export const examplesByCount = (make: (count: number) => Partial<TaskValues>): Record<string, Partial<TaskValues>> => Object.fromEntries(COUNTS.map((c) => [c, make(Number(c))]));

export const mean = (numbers: number[]): number | undefined => (numbers.length > 0 ? numbers.reduce((a, b) => a + b, 0) / numbers.length : undefined);
export const numbers = (entries: TaskValues[], pick: (e: TaskValues) => number | undefined): number[] => entries.map(pick).filter((n): n is number => n !== undefined);
/** Среднее оценки 0–10: «5,3» */
export const decimal = (n: number): string => n.toFixed(1).replace('.', ',');
