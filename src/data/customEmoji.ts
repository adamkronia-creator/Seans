import { psychoanalysis } from './psychoanalysis';
import { stickerPacks, cssArt, type Sticker } from './stickers';

// Сохраняем базовый знак и селектор варианта в одной графеме. В обычных
// текстовых полях и за пределами приложения остаётся читаемый Unicode.
const session = [
  ['❤', 'support', 'Я рядом', 'поддержка сердце забота рука'],
  ['🛋', 'chair', 'Приглашаю', 'кресло кабинет встреча консультация'],
  ['📅', 'booking', 'Запись подтверждена', 'записаться дата календарь встреча'],
  ['💬', 'talk', 'Давайте поговорим', 'диалог разговор сообщение'],
  ['🎧', 'listen', 'Я слушаю', 'кот наушники слышу внимание'],
  ['🔒', 'privacy', 'Между нами', 'доверие тайна замок конфиденциальность'],
  ['📔', 'journal', 'Дневник чувств', 'заметки записи задание эмоции'],
  ['⏰', 'time', 'Время встречи', 'часы начало сеанс напоминание'],
  ['💨', 'breath', 'Дышим', 'дыхание вдох выдох облако спокойствие'],
  ['☕', 'pause', 'Пауза', 'чай кофе чашка перерыв отдых'],
  ['😢', 'tears', 'Можно плакать', 'кот грусть слезы печаль'],
  ['🤧', 'tissue', 'Салфетки', 'платок слезы забота'],
  ['🧶', 'thoughts', 'Клубок мыслей', 'тревога запутался нить'],
  ['💡', 'insight', 'Озарение', 'идея инсайт лампочка понимание'],
  ['🌱', 'growth', 'Маленький шаг', 'росток рост успех прогресс'],
  ['🫂', 'hug', 'Обнимаю', 'кот объятия любовь тепло сердце'],
  ['😄', 'joy', 'Радуюсь', 'кот радость счастье восторг улыбка смех'],
  ['😡', 'anger', 'Я злюсь', 'кот злость гнев раздражение ярость'],
  ['😰', 'anxiety', 'Мне тревожно', 'кот тревога страх беспокойство волнение'],
  ['🤔', 'doubt', 'Сомневаюсь', 'кот вопрос не знаю думаю сомнение'],
  ['😳', 'shy', 'Смущаюсь', 'кот стыд смущение неловко застенчивость'],
  ['🥱', 'tired', 'Нет сил', 'кот усталость выгорание устал зеваю'],
  ['😌', 'relief', 'Стало легче', 'кот облегчение спокойствие покой выдох'],
  ['🥹', 'proud', 'Горжусь собой', 'кот гордость медаль достижение успех'],
  ['🌙', 'sleep', 'Пора спать', 'сон отдых ночь луна засыпаю'],
  ['💧', 'water', 'Глоток воды', 'вода стакан жажда пауза забота'],
  ['🕯', 'candle', 'Тепло', 'свеча свет уют огонек покой'],
  ['🪷', 'lotus', 'Здесь и сейчас', 'лотос медитация осознанность цветок'],
  ['🎵', 'music', 'Любимая музыка', 'нота мелодия расслабление отдых'],
  ['🪨', 'stones', 'Заземление', 'камни опора тело устойчивость баланс'],
  ['🔋', 'charge', 'Пополняю силы', 'ресурс заряд батарея энергия восстановление'],
  ['🏠', 'home', 'Безопасное место', 'дом безопасность уют укрытие'],
  ['🛡', 'shield', 'Мои границы', 'защита щит личные границы'],
  ['✋', 'stop', 'Стоп', 'ладонь рука нет хватит остановка отказ'],
  ['⚖', 'balance', 'Равновесие', 'весы баланс выбор решение'],
  ['⚓', 'anchor', 'Точка опоры', 'якорь устойчивость поддержка'],
  ['🔑', 'key', 'Нашёлся ключ', 'решение открытие понимание'],
  ['🧭', 'compass', 'Мой путь', 'компас направление ценности ориентир'],
  ['🧩', 'puzzle', 'Всё сложилось', 'пазл понимание связь картина'],
  ['🏮', 'light', 'Вижу свет', 'фонарь надежда выход поддержка'],
  ['💻', 'video', 'Я на связи', 'онлайн звонок видеосвязь ноутбук сессия'],
  ['💌', 'letter', 'Письмо себе', 'конверт сообщение письмо любовь'],
  ['🔔', 'bell', 'Напоминание', 'колокольчик встреча звонок уведомление'],
  ['⌛', 'hourglass', 'Мне нужно время', 'песочные часы ожидание темп подумать'],
  ['🎯', 'goal', 'Моя цель', 'мишень фокус намерение план'],
  ['📋', 'checklist', 'Задание готово', 'домашнее задание список отметка практика'],
  ['🔎', 'explore', 'Давайте изучим', 'лупа исследование внимание детали'],
  ['🧠', 'mind', 'Работа мысли', 'мозг мышление идея размышление'],
  ['🩹', 'healing', 'Заживает', 'сердце пластырь восстановление забота боль'],
  ['🦋', 'change', 'Перемены', 'бабочка изменение развитие свобода'],
  ['🌈', 'rainbow', 'Есть надежда', 'радуга свет вера надежда'],
  ['🏔', 'summit', 'Получилось', 'гора вершина флаг победа успех'],
  ['🎈', 'release', 'Отпускаю', 'шарик свобода расставание легкость'],
  ['☂', 'umbrella', 'Я укрою', 'зонт дождь защита поддержка рядом'],
  ['🌻', 'thanks', 'Спасибо', 'подсолнух благодарность цветок'],
  ['⭐', 'progress', 'Вижу прогресс', 'звезда достижение похвала молодец успех'],
];

function pack(title: string, selector: string, items: (Sticker & { sign: string; keywords?: string })[]) {
  const emojis = items.map(item => item.sign + selector);
  return { title, items, emojis, tab: items[0].sign };
}

function svgItems(folder: string, entries: string[][]) {
  return entries.map(([sign, key, title, keywords]) => {
    const id = folder + '/' + key;
    const src = './packs/' + id + '.svg';
    return { sign, title, keywords, id, src, stillSrc: src + '?still#still' };
  });
}

export const emojiPacks = {
  clovlets: pack('Clovlets', '\u{E0100}', stickerPacks.clovlets.items.map(item => ({ ...item, sign: Array.from(item.value)[0] }))),
  session: pack('На приёме', '\u{E0101}', svgItems('session', session)),
  psychoanalysis: pack('Psychoanalysis Collection', '\u{E010C}', svgItems('psychoanalysis', psychoanalysis)),
};
export type EmojiPackId = keyof typeof emojiPacks;
// Один рисунок Clovlets имеет два сохранённых кода — эмодзи и стикера.
// В панели и истории оба соответствуют одной плитке.
export const emojiByStickerId = new Map(emojiPacks.clovlets.items.map((item, index) =>
  [item.id, emojiPacks.clovlets.emojis[index]]));

export const customEmoji = new Map(Object.values(emojiPacks).flatMap(pack =>
  pack.emojis.map((value, i) => [value, { ...pack.items[i], pack: pack.title }] as const)));
// Стикер в тексте тоже занимает одну графему. Селекторы сохраняют набор
// и вариант при восстановлении черновика, в том числе для двух версий Clovlets.
for (const pack of Object.values(stickerPacks)) {
  for (const item of pack.items) {
    customEmoji.set(item.value, { ...item, sign: Array.from(item.value)[0], pack: pack.title });
  }
}
export const customEmojiPattern = /(\p{Extended_Pictographic}[\u{E0100}-\u{E010C}])/u;


// Одна последовательность, включая составные знаки, оттенки кожи, флаги и клавиши.
const single = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|🏴[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
export function isSingleEmoji(text: string) {
  return customEmoji.has(text) || (single.test(text) && !/^[©®™]$/u.test(text));
}

/** Вставляем картинку как строчный элемент. При вставке закрытого для
 * правки span Chromium выносит его за границу последнего абзаца. */
export function customEmojiNode(value: string) {
  const item = customEmoji.get(value);
  if (!item) return;
  const image = document.createElement('img');
  image.className = 'composer__clovlet';
  image.src = item.src;
  image.alt = value;
  image.draggable = false;
  image.setAttribute('aria-label', item.title);
  if (item.pixel) image.style.imageRendering = 'pixelated';
  if (item.stillSrc) image.style.setProperty('--still-art', cssArt(item.stillSrc));
  return image;
}
