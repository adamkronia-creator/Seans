/** В истории хранится только устойчивый идентификатор. Ссылки всегда из местного каталога. */
export interface Sticker {
  id: string;
  title: string;
  src: string;
  stillSrc?: string;
  pixel?: boolean;
}

// Относительный url() из переменной CSS считается от файла стилей в assets/.
export function cssArt(src: string) {
  return 'url("' + new URL(src, document.baseURI).href + '")';
}

// Текстовое представление стикера — один знак с постоянным селектором
// варианта. Идентификатор и значение не зависят от порядка в наборе.
export type InlineSticker = Sticker & { value: string };

const clovlets: InlineSticker[] = [
  ['love', 'Любовь', '❤'], ['cat', 'Котик', '🐱'], ['tea', 'Чай', '🍵'], ['sprout', 'Росток', '🌱'],
  ['laugh', 'Смех', '😂'], ['bunny', 'Зайчик', '🐰'], ['sun', 'Солнце', '☀'], ['moon', 'Луна', '🌙'],
  ['thanks', 'Спасибо', '🙏'], ['thumbs-up', 'Класс', '👍'], ['celebrate', 'Праздник', '🎉'], ['thinking', 'Думаю', '🤔'],
  ['wow', 'Вау', '😮'], ['happy', 'Радость', '😊'], ['sad', 'Грусть', '😢'], ['cool', 'Круто', '😎'],
  ['fire', 'Огонь', '🔥'], ['100', 'Сто процентов', '💯'], ['bear', 'Медведь', '🐻'], ['frog', 'Лягушонок', '🐸'],
  ['panda', 'Панда', '🐼'], ['fox', 'Лиса', '🦊'], ['dog', 'Собака', '🐶'], ['duck', 'Утка', '🦆'],
  ['ghost', 'Привидение', '👻'], ['octopus', 'Осьминог', '🐙'], ['capybara', 'Капибара', '🦫'], ['penguin', 'Пингвин', '🐧'],
  ['done', 'Готово', '✅'], ['yes', 'Да', '👌'], ['no', 'Нет', '👎'], ['review', 'Проверка', '🔎'],
  ['idea', 'Идея', '💡'], ['question', 'Вопрос', '❓'], ['important', 'Важно', '❗'], ['reminder', 'Напоминание', '⏰'],
  ['focus', 'Фокус', '🎯'], ['rocket', 'Ракета', '🚀'], ['progress', 'Прогресс', '📈'], ['flag', 'Флаг', '🚩'],
  ['coffee', 'Кофе', '☕'], ['cookie', 'Печенье', '🍪'], ['croissant', 'Круассан', '🥐'], ['toast', 'Тост', '🍞'],
  ['avocado', 'Авокадо', '🥑'], ['cherry', 'Вишня', '🍒'], ['peach', 'Персик', '🍑'], ['cupcake', 'Кекс', '🧁'],
  ['pizza', 'Пицца', '🍕'], ['book', 'Книга', '📖'], ['sleep', 'Сон', '😴'], ['cloud', 'Облако', '☁'],
  ['rainbow', 'Радуга', '🌈'], ['sparkle', 'Блеск', '✨'], ['flower', 'Цветок', '🌸'], ['mushroom', 'Гриб', '🍄'],
  ['planet', 'Планета', '🪐'], ['butterfly', 'Бабочка', '🦋'], ['tulip', 'Тюльпан', '🌷'], ['lucky', 'Удача', '🍀'],
].map(([key, title, sign]) => ({
  id: 'clovlets/' + key, title, src: './packs/clovlets/' + key + '.webp', value: sign + '\u{E0102}',
}));

const noto: InlineSticker[] = [
  ['1f970', 'Нежность'], ['1f917', 'Объятие'], ['1f44b', 'Привет'], ['1f331', 'Росток'],
  ['1f49b', 'Сердце'], ['1f60a', 'Улыбка'], ['1f343', 'Листья'], ['1f622', 'Грусть'],
  ['1f60c', 'Облегчение'], ['1f31e', 'Солнце'], ['1f64f', 'Спасибо'], ['2728', 'Искры'],
].map(([key, title]) => ({
  value: String.fromCodePoint(parseInt(key, 16), 0xE0103),
  id: 'noto/' + key, title, src: './packs/noto/' + key + '.webp', stillSrc: './packs/noto/still/' + key + '.webp',
}));

const bananamoji: InlineSticker[] = [
  ['fox', 'Лиса', '🦊'], ['duck', 'Утка', '🦆'], ['pig', 'Поросёнок', '🐷'],
].flatMap(([animal, name, sign]) =>
  [
    ['hello', 'привет', '\u{E0104}'], ['love', 'любовь', '\u{E0105}'],
    ['joy', 'радость', '\u{E0106}'], ['sleeping', 'сон', '\u{E0107}'],
    ['nerd', 'в очках', '\u{E0108}'], ['sad', 'грусть', '\u{E0109}'],
    ['party', 'праздник', '\u{E010A}'], ['heart_eyes', 'восторг', '\u{E010B}'],
  ].map(([emotion, title, selector]) => ({
    value: sign + selector,
    id: 'bananamoji/' + animal + '_' + emotion, title: name + ' · ' + title, pixel: true,
    src: './packs/bananamoji/' + animal + '_' + emotion + '.png',
  })),
);

export const stickerPacks = {
  clovlets: { title: 'Clovlets', items: clovlets },
  noto: { title: 'Живые эмоции', items: noto },
  bananamoji: { title: 'Пиксельные друзья', items: bananamoji },
};
export type StickerPackId = keyof typeof stickerPacks;
export const stickers = new Map(Object.values(stickerPacks).flatMap(pack => pack.items.map(item => [item.id, item])));
export const stickerByValue = new Map(Array.from(stickers.values(), item => [item.value, item]));
