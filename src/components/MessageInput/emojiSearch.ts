import { customEmoji, emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import { baseEmoji, withTone } from '../../data/emojiVariants';
import keywords from '../../data/emojiKeywords.json';
// Русские названия из emojibase-data 15.3.2 (public/emojibase-LICENSE.txt).
import names from '../../data/emojiNames.json';
import { normalizeSearch, searchTerms } from './pickerSearch';

export function emojiTitle(value: string) {
  return customEmoji.get(value)?.title ?? (names as Record<string, string>)[baseEmoji(value)] ?? value;
}

const meanings = new Map(Object.entries({
  'запись': 'booking',
  'мне тяжело': 'support hug listen breath pause umbrella',
  'мне плохо': 'support hug listen breath pause',
  'мне страшно': 'anxiety support breath home',
  'нужно время': 'hourglass pause time',
  'я слушаю': 'listen talk',
  'давайте перенесем': 'time booking bell hourglass',
  'перенести встречу': 'time booking bell',
  'хочу поговорить': 'talk listen chair',
  'я устал': 'tired pause charge sleep',
  'я устала': 'tired pause charge sleep',
  'до встречи': 'thanks time video',
  'добрый день': 'chair video talk',
}));
const associations: Record<string, string> = {
  support: 'поддержать поддержи помощь помоги помогать тяжело сопереживание',
  hug: 'обнять обнимашки обнимаю обнять поддержка утешение',
  breath: 'дышать подышать дыши успокоиться успокоение тревога',
  pause: 'передышка отдохнуть остановиться',
  anxiety: 'тревожность тревожусь тревожиться страшно паника стресс',
  chair: 'психолог психотерапевт терапия здравствуйте привет',
  talk: 'психолог беседа поговорить общение',
  listen: 'психолог выслушать слушать сочувствие',
  booking: 'психолог записаться перенос перенести перенесем',
  time: 'перенос перенести перенесем расписание',
  thanks: 'пока прощание благодарю',
  video: 'привет здравствуйте',
  tears: 'плачу плакать грустно',
  joy: 'рад радуюсь весело',
  anger: 'злость злиться сердит злюсь',
};
const aliases: Record<string, string> = {};
for (const group of [
  'кот коты кота котов котик котики кошка кошки кошек котенок котята',
  'объятия объятие обнять обниму обнимаю обнимашки обниматься',
  'дышать дышим дыхание подышать дыши',
  'тревога тревожность тревожно тревоги тревожусь',
  'собака собаки пес песик щенок',
  'сердце сердца сердечко сердечки', 'улыбка улыбаться улыбаюсь улыбки',
  'психолог психолога психологи психологу психотерапевт',
  'поддержка поддержать поддержи поддержкой поддержки',
  'пауза передышка перерыв', 'запись записи записаться',
]) {
  const terms = group.split(' ');
  for (const term of terms) aliases[term] = terms[0];
}

function stem(word: string) {
  if (Object.hasOwnProperty.call(aliases, word)) return aliases[word];
  return word.replace(/^([а-я]{4,}?)(иями|ами|ями|ыми|ого|ему|ому|ать|ять|ить|ов|ев|ам|ям|ах|ях|ой|ая|ые|ый|ий|ую|ом|а|у|е|ы|и|я|ю)$/u, '$1');
}

// Одна замена, вставка, потеря или перестановка соседних букв.
function typo(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + Number(a.length > b.length)) === b.slice(i + Number(b.length > a.length));
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function entry(value: string, tags: string) {
  const item = customEmoji.get(value);
  const session = item?.id.startsWith('session/') ? item.id.slice(8) : '';
  const title = normalizeSearch(emojiTitle(value));
  const aliases = item?.packId === 'cbt' ? 'cbt когнитивно поведенческая терапия' : '';
  const terms = [...new Set(searchTerms(normalizeSearch([title, tags, item?.pack, aliases, item?.keywords.join(' '), associations[session]].join(' '))))];
  const topic = item?.categoryTitle ? searchTerms(normalizeSearch(item.categoryTitle)) : [];
  return { value, session, title, terms, topic, roots: terms.map(stem) };
}
const system = Object.entries(keywords).map(([value, tags]) => entry(value, tags));
const packs = new Map(Array.from(customEmoji.keys(), value => [value, entry(value, '')]));

export function findEmoji(raw: string, installed: EmojiPackId[], extra: string[],
  tone: string, boost: Map<string, number>) {
  const query = normalizeSearch(raw.trim());
  const words = searchTerms(query);
  const phrase = meanings.get(words.join(' '))?.split(' ') ?? [];
  const roots = words.map(stem);
  const base = baseEmoji(query);
  const results: { value: string; score: number }[] = [];
  const suggestions: typeof results = [];
  const values = [...installed.flatMap(id => emojiPacks[id].emojis), ...extra];
  for (const row of [...values.map(value => packs.get(value)!), ...system]) {
    const { value, session, title, terms } = row;
    const exact = base === value;
    const meaning = phrase.indexOf(session);
    let fuzzy = false;
    let score = exact ? 200 : meaning >= 0 ? 150 - meaning * 8 : title === query ? 120 : 0;
    if (!score) {
      if (!words.length || /\p{Extended_Pictographic}/u.test(query)) continue;
      let total = 0;
      for (let i = 0; i < words.length; i++) {
        const word = words[i];
        if (terms.includes(word)) total += 80;
        else if (row.roots.includes(roots[i])) total += 70;
        else if (terms.some(t => t.startsWith(word))) total += 60;
        // Совпадение с общей темой слабее собственного ключевого слова даже у недавнего эмодзи.
        else if (row.topic.some(t => t.startsWith(word))) total += 45;
        else if (terms.some(t => typo(word, t))) { total += 40; fuzzy = true; }
        else if (terms.some(t => t.includes(word))) total += 25;
        else { total = 0; break; }
      }
      if (!total) continue;
      score = total / words.length + (title.startsWith(query) ? 12 : 0) + (session ? 8 : 0);
    }
    const display = exact && /\p{Emoji_Modifier}/u.test(query) ? query : customEmoji.has(value) ? value : withTone(value, tone);
    (fuzzy ? suggestions : results).push({ value: display, score: score + (boost.get(value) ?? 0) });
  }
  return (results.length ? results : suggestions).sort((a, b) => b.score - a.score).map(row => row.value);
}
