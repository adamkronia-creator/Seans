import { stickerPacks } from './stickers';

// Сохраняем базовый знак и селектор варианта в одной графеме. В обычных
// текстовых полях и за пределами приложения остаётся читаемый Unicode.
const bases = [
  '❤','🐱','🍵','🌱','😂','🐰','☀','🌙','🙏','👍','🎉','🤔',
  '😮','😊','😢','😎','🔥','💯','🐻','🐸','🐼','🦊','🐶','🦆',
  '👻','🐙','🦫','🐧','✅','👌','👎','🔎','💡','❓','❗','⏰',
  '🎯','🚀','📈','🚩','☕','🍪','🥐','🍞','🥑','🍒','🍑','🧁',
  '🍕','📖','😴','☁','🌈','✨','🌸','🍄','🪐','🦋','🌷','🍀',
];
export const clovlets = new Map(stickerPacks.clovlets.items.map((item, i) => [bases[i] + '\u{E0100}', item]));
export const clovletPattern = /(\p{Extended_Pictographic}\u{E0100})/u;

// Одна последовательность, включая составные знаки, оттенки кожи, флаги и клавиши.
const single = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|🏴[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u;
export function isSingleEmoji(text: string) {
  return clovlets.has(text) || (single.test(text) && !/^[©®™]$/u.test(text));
}

/** В редакторе храним тот же текст, что в сообщении, для выделения и отмены. */
export function clovletNode(value: string) {
  const item = clovlets.get(value);
  if (!item) return;
  const span = document.createElement('span');
  span.contentEditable = 'false';
  span.className = 'composer__clovlet';
  span.textContent = value;
  span.style.backgroundImage = 'url("' + item.src + '")';
  span.setAttribute('aria-label', item.title);
  return span;
}
