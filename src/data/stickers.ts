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

const clovlets: Sticker[] = [
  ['love', 'Любовь'], ['cat', 'Котик'], ['tea', 'Чай'], ['sprout', 'Росток'],
  ['laugh', 'Смех'], ['bunny', 'Зайчик'], ['sun', 'Солнце'], ['moon', 'Луна'],
  ['thanks', 'Спасибо'], ['thumbs-up', 'Класс'], ['celebrate', 'Праздник'], ['thinking', 'Думаю'],
  ['wow', 'Вау'], ['happy', 'Радость'], ['sad', 'Грусть'], ['cool', 'Круто'],
  ['fire', 'Огонь'], ['100', 'Сто процентов'], ['bear', 'Медведь'], ['frog', 'Лягушонок'],
  ['panda', 'Панда'], ['fox', 'Лиса'], ['dog', 'Собака'], ['duck', 'Утка'],
  ['ghost', 'Привидение'], ['octopus', 'Осьминог'], ['capybara', 'Капибара'], ['penguin', 'Пингвин'],
  ['done', 'Готово'], ['yes', 'Да'], ['no', 'Нет'], ['review', 'Проверка'],
  ['idea', 'Идея'], ['question', 'Вопрос'], ['important', 'Важно'], ['reminder', 'Напоминание'],
  ['focus', 'Фокус'], ['rocket', 'Ракета'], ['progress', 'Прогресс'], ['flag', 'Флаг'],
  ['coffee', 'Кофе'], ['cookie', 'Печенье'], ['croissant', 'Круассан'], ['toast', 'Тост'],
  ['avocado', 'Авокадо'], ['cherry', 'Вишня'], ['peach', 'Персик'], ['cupcake', 'Кекс'],
  ['pizza', 'Пицца'], ['book', 'Книга'], ['sleep', 'Сон'], ['cloud', 'Облако'],
  ['rainbow', 'Радуга'], ['sparkle', 'Блеск'], ['flower', 'Цветок'], ['mushroom', 'Гриб'],
  ['planet', 'Планета'], ['butterfly', 'Бабочка'], ['tulip', 'Тюльпан'], ['lucky', 'Удача'],
].map(([key, title]) => ({ id: 'clovlets/' + key, title, src: './packs/clovlets/' + key + '.webp' }));

const noto: Sticker[] = [
  ['1f970', 'Нежность'], ['1f917', 'Объятие'], ['1f44b', 'Привет'], ['1f331', 'Росток'],
  ['1f49b', 'Сердце'], ['1f60a', 'Улыбка'], ['1f343', 'Листья'], ['1f622', 'Грусть'],
  ['1f60c', 'Облегчение'], ['1f31e', 'Солнце'], ['1f64f', 'Спасибо'], ['2728', 'Искры'],
].map(([key, title]) => ({
  id: 'noto/' + key, title, src: './packs/noto/' + key + '.webp',
}));

const bananamoji: Sticker[] = [['fox', 'Лиса'], ['duck', 'Утка'], ['pig', 'Поросёнок']].flatMap(([animal, name]) =>
  [['hello', 'привет'], ['love', 'любовь'], ['joy', 'радость'], ['sleeping', 'сон'],
    ['nerd', 'в очках'], ['sad', 'грусть'], ['party', 'праздник'], ['heart_eyes', 'восторг']]
    .map(([emotion, title]) => ({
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
