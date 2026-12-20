import type { LibraryItem } from './library';

// Короткая подпись на плитке и в шапке. Полное название остаётся в каталоге и поиске.
const taskLabels: Record<string, string> = {
  evidence: 'За и против',
  pie: 'Пирог',
  smer: 'СМЭР',
  activation: 'Активность',
  worry: 'Тревога',
  should: 'Я должен?',
  choice: 'Выбор',
  phrase: 'Фраза',
  secret: 'Втайне',
  'self-compassion': 'Письмо',
  'assertive-no': 'Отказ',
  'good-enough': 'Достаточно',
};

export function materialLabel(item: LibraryItem) {
  return item.abbr || taskLabels[item.id] || item.title;
}
