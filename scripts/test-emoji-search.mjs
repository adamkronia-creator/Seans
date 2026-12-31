import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const bundle = await build({
  stdin: { contents: `
    export * from './src/components/MessageInput/emojiSearch';
    export * from './src/components/MessageInput/emojiHistory';
    export * from './src/data/emojiVariants';
    export { emojiPacks, customEmoji, customEmojiPattern, emojiRun } from './src/data/customEmoji';
    export { EMOJI_GROUPS } from './src/data/emojiSet';
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs',
});
let data = JSON.stringify(['😀', '🙂'].map(value => ({ value, time: Date.now(), count: 1 })));
const module = {};
runInNewContext(bundle.outputFiles[0].text, {
  module, localStorage: { getItem: () => data, setItem: (_, next) => { data = next; } },
});
const { emojiTitle, findEmoji, baseEmoji, supportsTone, withTone, EMOJI_GROUPS,
  rankedHistory, readHistory, remember, searchBoost } = module.exports;
const search = (query, packs = Object.keys(module.exports.emojiPacks)) => findEmoji(query, packs, '', searchBoost());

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

test('сохраняются недавние, частота и приоритет избранного', () => {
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
  const matches = findEmoji('поддержка', ['session'], '', new Map([[growth, 6]]));
  assert.equal(emojiTitle(matches[0]), 'Я рядом');
  assert.ok(matches.includes(growth));
});

test('КПТ — шесть тем, стабильные графемы, поиск на русском и английском', () => {
  const { emojiPacks, customEmoji, customEmojiPattern, emojiRun } = module.exports;
  const { emojis, items } = emojiPacks.cbt;
  assert.equal(new Set(emojis).size, 60);
  const topics = new Set(items.map(item => item.categoryId));
  assert.equal(topics.size, 6);
  for (const id of topics) assert.equal(items.filter(item => item.categoryId === id).length, 10);
  for (const [i, value] of emojis.entries()) {
    assert.equal(value.match(customEmojiPattern)?.[0], value);
    assert.equal(customEmoji.get(value), items[i]);
    assert.equal(emojiRun(value + '😊')?.length, 2);
    assert.ok(items[i].categoryTitle);
  }
  for (const query of ['кпт', 'cbt', 'когнитивно-поведенческая терапия']) {
    assert.equal(search(query).filter(value => emojis.includes(value)).length, 60);
  }
  assert.equal(emojiTitle(search('катастрофизация')[0]), 'Катастрофизация');
  assert.equal(emojiTitle(search('кпт дневник')[0]), 'Дневник мыслей');
  assert.equal(emojiTitle(search('экспозиция')[0]), 'Лестница экспозиции');
  assert.ok(!search('кпт', ['session']).some(value => emojis.includes(value)));
});
