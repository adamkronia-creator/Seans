import { stickerPacks, type Sticker } from './stickers';

// Сохраняем базовый знак и селектор варианта в одной графеме. В обычных
// текстовых полях и за пределами приложения остаётся читаемый Unicode.
const bases = [
  '❤','🐱','🍵','🌱','😂','🐰','☀','🌙','🙏','👍','🎉','🤔',
  '😮','😊','😢','😎','🔥','💯','🐻','🐸','🐼','🦊','🐶','🦆',
  '👻','🐙','🦫','🐧','✅','👌','👎','🔎','💡','❓','❗','⏰',
  '🎯','🚀','📈','🚩','☕','🍪','🥐','🍞','🥑','🍒','🍑','🧁',
  '🍕','📖','😴','☁','🌈','✨','🌸','🍄','🪐','🦋','🌷','🍀',
];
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
];

function pack(title: string, selector: string, items: (Sticker & { sign: string; keywords?: string })[]) {
  const emojis = items.map(item => item.sign + selector);
  return { title, items, emojis, tab: items[0].sign };
}

export const emojiPacks = {
  clovlets: pack('Clovlets', '\u{E0100}', stickerPacks.clovlets.items.map((item, i) => ({ ...item, sign: bases[i] }))),
  session: pack('На приёме', '\u{E0101}', session.map(([sign, key, title, keywords]) => {
    const src = './packs/session/' + key + '.svg';
    return { sign, title, keywords, id: 'session/' + key, src, stillSrc: src + '#still' };
  })),
};
export type EmojiPackId = keyof typeof emojiPacks;
export function isEmojiPack(id: string): id is EmojiPackId {
  return Object.prototype.hasOwnProperty.call(emojiPacks, id);
}

export const customEmoji = new Map(Object.values(emojiPacks).flatMap(pack =>
  pack.emojis.map((value, i) => [value, { ...pack.items[i], pack: pack.title }] as const)));
export const customEmojiPattern = /(\p{Extended_Pictographic}[\u{E0100}\u{E0101}])/u;

// Одна последовательность, включая составные знаки, оттенки кожи, флаги и клавиши.
const single = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|🏴[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
export function isSingleEmoji(text: string) {
  return customEmoji.has(text) || (single.test(text) && !/^[©®™]$/u.test(text));
}

/** В редакторе храним тот же текст, что в сообщении, для выделения и отмены. */
export function customEmojiNode(value: string) {
  const item = customEmoji.get(value);
  if (!item) return;
  const span = document.createElement('span');
  span.contentEditable = 'false';
  span.className = 'composer__clovlet';
  span.textContent = value;
  span.style.setProperty('--emoji-art', 'url("' + item.src + '")');
  if (item.stillSrc) span.style.setProperty('--still-art', 'url("' + item.stillSrc + '")');
  span.setAttribute('aria-label', item.title);
  return span;
}
