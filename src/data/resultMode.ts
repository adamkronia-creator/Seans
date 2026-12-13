/** Что клиент увидит сразу после прохождения теста */
export const RESULT_MODES = [
  { id: 'thanks', title: 'Благодарность' },
  { id: 'score', title: 'Только баллы' },
  { id: 'full', title: 'Заключение' },
  { id: 'custom', title: 'Свой текст' },
] as const;

export type ResultMode = typeof RESULT_MODES[number]['id'];

export interface Completion {
  result: ResultMode;
  completionText?: string;
}

export const needsCompletionText = ({ result, completionText }: Completion) =>
  result === 'custom' && !completionText?.trim();

// Черновик скрытого поля остаётся у специалиста.
export function completionOptions({ result, completionText }: Completion): Completion {
  return result === 'custom' ? { result, completionText: completionText?.trim() } : { result };
}

/** Название слепого теста, когда номера нет (старые сообщения): ничего не говорит о методике */
export const BLIND_FALLBACK_TITLE = 'Тест';

/** Название слепого теста для клиента: «Тест №» и день, месяц, год и время отправки подряд, например «Тест №131020261007» */
export function blindTitle(at: Date = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Тест №${two(at.getDate())}${two(at.getMonth() + 1)}${at.getFullYear()}${two(at.getHours())}${two(at.getMinutes())}`;
}
