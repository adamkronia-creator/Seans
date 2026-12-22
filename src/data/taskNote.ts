import type { LibraryItem } from './library';

const collectionNotes: Record<string, string> = {
  evidence: 'Коррекция мыслей и эмоций',
  pie: 'Коррекция вины и ответственности',
  smer: 'Общая психологическая коррекция',
  should: 'Выявление долженствований',
  choice: 'Выявление желаний и мотивов',
  phrase: 'Исследование воспоминаний',
  secret: 'Выявление желаний и мотивов',
  'self-compassion': 'Снижение самокритики',
  'assertive-no': 'Развитие навыка отказа',
  'good-enough': 'Проверка ожиданий и правил',
};

export function taskNote(item: LibraryItem) {
  return collectionNotes[item.id] ?? item.description;
}
