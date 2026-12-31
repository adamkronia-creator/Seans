import { EMOJI_GROUPS } from './emojiSet';

export const tones = ['', '🏻', '🏼', '🏽', '🏾', '🏿'];
const key = (value: string) => value.replace(/[\uFE0F\p{Emoji_Modifier}]/gu, '');
const bases = new Map(EMOJI_GROUPS.flatMap(group => group.emojis.map(value => [key(value), value] as const)));

export function baseEmoji(value: string) {
  return bases.get(key(value)) ?? value;
}

// В Emoji 15 у семей, борцов и танцоров в паре нет вариантов.
// Для пар с соединителем оттенок ставится у обоих людей.
export function supportsTone(value: string) {
  return /^\p{Emoji_Modifier_Base}/u.test(value) && !/^[👪👯🤼]|\u200D[👦👧🧒]|^🧑‍🧑/u.test(value);
}
export function withTone(value: string, tone: string) {
  if (!tone || value !== baseEmoji(value) || !supportsTone(value)) return value;
  return value.replace(/^(\p{Emoji_Modifier_Base})\uFE0F?|([👩👨🧑])$/gu, match => match.replace('\uFE0F', '') + tone);
}
