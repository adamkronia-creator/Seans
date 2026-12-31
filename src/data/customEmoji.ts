import { cbt } from './cbt';
import { psychoanalysis } from './psychoanalysis';
import { archived, clovlets } from './webpEmoji';
import { emojiTopics } from './emojiTopics';
import durations from './emojiDurations.json';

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

export interface Emoji {
  id: string;
  packId: string;
  pack: string;
  categoryId: string;
  categoryTitle?: string;
  title: string;
  keywords: string[];
  unicode: string;
  value: string;
  format: 'svg' | 'lottie' | 'webp';
  animated: boolean;
  src: string;
  preview: string;
  duration: number; // миллисекунды
  pixel?: boolean;
}

export type EmojiPackId = keyof typeof emojiTopics;

function pack(packId: EmojiPackId, title: string, selector: string, entries: string[][]) {
  const topics = new Map(emojiTopics[packId].flatMap(group =>
    group.keys.split(' ').map(key => [key, group] as const)));
  const items = entries.map(([unicode, key, name, tags = '']): Emoji => {
    const id = packId + '/' + key;
    const topic = topics.get(key)!;
    const format = id === 'psychoanalysis/talk' ? 'lottie' : packId === 'clovlets' ? 'webp' : 'svg';
    const src = './packs/' + id + '.' + format;
    const animated = format !== 'webp';
    return {
      id, packId, pack: title, categoryId: topic.id, title: name,
      categoryTitle: topic.title, keywords: tags.split(' ').filter(Boolean), unicode, value: unicode + selector,
      format, animated, src, duration: animated ? 3000 : 0,
      preview: animated ? './packs/' + packId + '/still/' + key + '.svg' : src,
    };
  });
  return { title, items, emojis: items.map(item => item.value) };
}

export const emojiPacks = {
  clovlets: pack('clovlets', 'Clovlets', '\u{E0100}', clovlets),
  session: pack('session', 'На приёме', '\u{E0101}', session),
  psychoanalysis: pack('psychoanalysis', 'Psychoanalysis Collection', '\u{E010C}', psychoanalysis),
  cbt: pack('cbt', 'КПТ', '\u{E010D}', cbt),
};

const archive = archived.map((item): Emoji => {
  const src = './packs/' + item.id + '.webp';
  const duration = (durations as Record<string, number>)[item.id] ?? 0;
  return {
    ...item, packId: item.id.split('/')[0], categoryId: 'archive', keywords: [],
    unicode: Array.from(item.value)[0], format: 'webp', animated: duration > 0, duration,
    src, preview: 'preview' in item ? item.preview : src,
  };
});

const catalog = [...Object.values(emojiPacks).flatMap(group => group.items), ...archive];
export const emojiById = new Map(catalog.map(item => [item.id, item]));
export const customEmoji = new Map(catalog.map(item => [item.value, item]));
// Старые коды Clovlets ведут на тот же объект и не создают вторую плитку.
for (const item of emojiPacks.clovlets.items) customEmoji.set(item.unicode + '\u{E0102}', item);

export function emojiValue(value: string) {
  return (customEmoji.get(value) ?? emojiById.get(value))?.value ?? value;
}

export const customEmojiPattern = /(\p{Extended_Pictographic}[\u{E0100}-\u{E010D}])/u;


// Одна последовательность, включая составные знаки, оттенки кожи, флаги и клавиши.
const single = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|🏴[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
export function isSingleEmoji(text: string) {
  return customEmoji.has(text) || (single.test(text) && !/^[©®™]$/u.test(text));
}

// Одна графема может включать тон кожи, флаг, селектор набора или несколько знаков с ZWJ.
export function emojiRun(text: string): string[] | undefined {
  if (!text || text.length > 192) return;
  const units = text.match(/\p{Regional_Indicator}{2}|.(?:[\p{Mark}\p{Emoji_Modifier}\u{E0020}-\u{E007F}]|\u200D.)*/gsu);
  if (units && units.length <= 3 && units.every(isSingleEmoji)) return units;
}

/** Вставляем картинку как строчный элемент. При вставке закрытого для
 * правки span Chromium выносит его за границу последнего абзаца. */
export function customEmojiNode(value: string) {
  const item = customEmoji.get(value);
  if (!item) return;
  const image = document.createElement('img');
  image.className = 'composer__inline-emoji';
  image.src = item.format === 'lottie' ? item.preview : item.src;
  image.alt = value;
  image.draggable = false;
  image.setAttribute('aria-label', item.title);
  if (item.pixel) image.style.imageRendering = 'pixelated';
  if (item.animated) image.style.setProperty('--still-art', 'url("' + new URL(item.preview, document.baseURI).href + '")');
  return image;
}
