import keywords from '../../data/emojiKeywords.json';
import names from '../../data/emojiNames.json';
import { baseEmoji } from '../../data/emojiVariants';
import { normalizeSearch, searchTerms, stem } from './terms';

// В сборке Vite вычисляет эти строки заранее. Тесты читают те же исходные данные.
export default Object.entries(keywords).map(([value, tags]) => {
  const title = normalizeSearch((names as Record<string, string>)[baseEmoji(value)] ?? value);
  const terms = [...new Set(searchTerms(title + ' ' + normalizeSearch(tags)))];
  return { value, title, terms, roots: terms.map(stem), session: '', topic: [] as string[] };
});
