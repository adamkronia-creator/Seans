// Один порядок обработки слов и разделителей для обоих режимов.
export function searchTerms(query: string) {
  return query.split(/[\s\p{P}]+/u).filter(Boolean);
}
export function normalizeSearch(text: string) {
  return text.toLowerCase().replace(/ё/g, 'е');
}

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

export function stem(word: string) {
  if (Object.hasOwnProperty.call(aliases, word)) return aliases[word];
  return word.replace(/^([а-я]{4,}?)(иями|ами|ями|ыми|ого|ему|ому|ать|ять|ить|ов|ев|ам|ям|ах|ях|ой|ая|ые|ый|ий|ую|ом|а|у|е|ы|и|я|ю)$/u, '$1');
}
