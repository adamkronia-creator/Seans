import { type TaskSettingsData } from './taskValues';
import { SHOULD, CHOICE, PHRASE, SECRET, PIE } from '../content/tasks/reflection';
import { SMER, WORRY, ACTIVATION } from '../content/tasks/journals';
import { EVIDENCE } from '../content/tasks/evidence';
import { SELF_COMPASSION, ASSERTIVE_NO, GOOD_ENOUGH } from '../content/tasks/practice';

/*
 * Тексты заданий: описание, цель, разбор, регламент, поля бланка и пример.
 * Оформление опирается на «Поиск доказательств» и «Пирог ответственности».
 * «Письмо себе», «Спокойный отказ» и «Достаточно хорошо» адаптированы из практик Centre for Clinical Interventions.
 *
 * Как писать тексты (за этим следит наш тест в scripts/test-library.mjs):
 *   — клиенту на «вы», глаголами в повелительном наклонении («Запишите», «Оцените»); специалисту о клиенте в третьем лице и словом «клиент»,
 *     как в остальном интерфейсе, а не «пациент»;
 *   — инструкция идёт в порядке выполнения: сначала что делать, в самом конце как отвечать; абзацы коротки и не повторяются;
 *   — слова в «ёлочках» в инструкции набираются курсивом: так показаны названия граф и примеры фраз;
 *   — подпись текстового поля до 32 знаков встаёт на рамку поля (NOTCH_MAX в TaskForm), длиннее — вопросом над полем, а на рамке «Ваш ответ»;
 *   — тире «—» с пробелами, диапазоны через «–», «ёлочки», многоточие «…» одним знаком, буква «ё».
 */

export const TASKS: Record<string, TaskSettingsData> = {
  should: SHOULD,
  choice: CHOICE,
  phrase: PHRASE,
  secret: SECRET,
  pie: PIE,
  smer: SMER,
  worry: WORRY,
  activation: ACTIVATION,
  evidence: EVIDENCE,
  'self-compassion': SELF_COMPASSION,
  'assertive-no': ASSERTIVE_NO,
  'good-enough': GOOD_ENOUGH,
};
