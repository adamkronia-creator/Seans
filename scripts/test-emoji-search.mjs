import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const bundle = await build({
  stdin: { contents: `
    export * from './src/components/MessageInput/emojiSearch';
    export * from './src/components/MessageInput/emojiHistory';
    export * from './src/data/emojiVariants';
    export { emojiPacks, customEmoji, customEmojiPattern } from './src/data/customEmoji';
    export { EMOJI_GROUPS } from './src/data/emojiSet';
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs',
});
let data = JSON.stringify(['😀', '🙂']);
const module = {};
runInNewContext(bundle.outputFiles[0].text, {
  module, localStorage: { getItem: () => data, setItem: (_, next) => { data = next; } },
});
const { emojiTitle, findEmoji, baseEmoji, supportsTone, withTone, EMOJI_GROUPS,
  rankedHistory, readHistory, remember, searchBoost } = module.exports;
const search = (query, packs = ['session', 'clovlets', 'psychoanalysis']) => findEmoji(query, packs, [], '', searchBoost());

test('поиск по смыслу, словоформам, опечаткам и вставленным эмодзи', () => {
  for (const [query, expected] of Object.entries({
    обнять: 'Обнимаю', объятия: 'Обнимаю', дышим: 'Дышим', дышать: 'Дышим',
    передышка: 'Пауза', тревожность: 'Мне тревожно', психолог: 'Приглашаю',
    запись: 'Запись подтверждена', поддержка: 'Я рядом', подержка: 'Я рядом',
    'мне тяжело': 'Я рядом', 'нужно время': 'Мне нужно время', 'я слушаю': 'Я слушаю',
    'давайте перенесём': 'Время встречи', 'на приеме наушники': 'Я слушаю',
  })) assert.equal(emojiTitle(search(query)[0]), expected, query);
  for (const query of ['коты', 'кот', 'кошки']) assert.ok(search(query).includes('🐱'));
  assert.equal(search('👩🏿‍💻')[0], '👩🏿‍💻');
  assert.equal(search('👍🏽')[0], '👍🏽');
  assert.equal(search('ужжж').length, 0);
  assert.ok(!search('запись', []).includes(search('запись')[0]));
});

test('оттенки применяются только к подходящим системным знакам', () => {
  const values = EMOJI_GROUPS.flatMap(group => group.emojis);
  assert.equal(values.filter(supportsTone).length, 323);
  for (const value of values) assert.equal(baseEmoji(withTone(value, '🏽')), value);
  assert.equal(withTone('👩‍💻', '🏻'), '👩🏻‍💻');
  assert.equal(withTone('👨‍👩‍👦', '🏻'), '👨‍👩‍👦');
  assert.equal(withTone('👩‍❤️‍👩', '🏻'), '👩🏻‍❤️‍👩🏻');
});

test('сохраняются старые недавние, частота и приоритет избранного', () => {
  assert.equal(readHistory()[0].value, '😀');
  for (let i = 0; i < 10; i++) remember('🙂');
  for (const emoji of EMOJI_GROUPS[0].emojis.slice(30, 65)) remember(emoji);
  assert.equal(rankedHistory(readHistory(), [])[0], '🙂');
  assert.equal(rankedHistory(readHistory(), ['😀'])[1], '😀');
  assert.ok(searchBoost().get('🙂') > searchBoost().get('😀'));
});

test('Psychoanalysis Collection — 60 уникальных кодов и поиск по авторам', () => {
  const { emojiPacks, customEmoji, customEmojiPattern } = module.exports;
  const { emojis, items } = emojiPacks.psychoanalysis;
  assert.equal(new Set(emojis).size, 60);
  for (const [i, value] of emojis.entries()) {
    assert.equal(value.match(customEmojiPattern)?.[0], value);
    assert.equal(customEmoji.get(value).id, items[i].id);
  }
  assert.equal(emojiTitle(search('очки фрейда')[0]), 'Очки Фрейда');
  assert.equal(emojiTitle(search('винникотт')[0]), 'Переходный объект');
  assert.ok(!search('винникотт', ['session']).includes(search('винникотт')[0]));
});

test('Недавний эмодзи из темы не вытесняет точное совпадение по ключевому слову', () => {
  const { emojiPacks } = module.exports;
  const { items, emojis } = emojiPacks.session;
  const growth = emojis[items.findIndex(item => item.id === 'session/growth')];
  const matches = findEmoji('поддержка', ['session'], [], '', new Map([[growth, 6]]));
  assert.equal(emojiTitle(matches[0]), 'Я рядом');
  assert.ok(matches.includes(growth));
});
