import { test } from 'node:test';
import { emojiStills } from './emoji-stills.mjs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const bundle = await build({
  stdin: { contents: `
    export * from './src/data/chatStore';
    export { emojiById, emojiRun, customEmoji, customEmojiPattern, isSingleEmoji, emojiPacks } from './src/data/customEmoji';
    export { logStep, readClientData } from './src/data/clientStore';
    export { testBlank } from './src/data/testBlank';
    export { testSettings } from './src/data/testSettings';
    export { LIBRARY } from './src/data/library';
    export * from './src/data/chatSession';
    export { linkedResultId } from './src/data/resultLinks';
    export { finishRun, conclusionFromAnswers } from './src/data/testScoring';
    export { answerQuestion, findSelfResult, getRun, questionOrder, rememberQuestion, resetRun } from './src/data/selfTest';
    export { editTaskRun, finishTaskRun, findTaskResult, getTaskRun, setTaskRunStep, resetTaskRun } from './src/data/selfTask';
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'chat-fixtures', setup(builder) {
    builder.onLoad({ filter: /\.(webp|png|jpe?g|svg)$/ }, () => ({ contents: "export default 'asset';" }));
    builder.onLoad({ filter: /data\/profile\.ts$/ }, () => ({ contents: "export const getProfileName = () => 'Тест';" }));
  } }],
});

function fixture({ localStorage, writable = true, fail = () => false } = {}) {
  const values = new Map();
  const sessionStorage = {
    get length() { return values.size; },
    key: i => Array.from(values.keys())[i] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (!writable || fail(key)) throw new Error('Storage unavailable');
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
  return () => {
    const module = { exports: {} };
    const timers = [];
    runInNewContext(bundle.outputFiles[0].text, {
      module, sessionStorage, localStorage, setTimeout: (callback, ms) => timers.push({ callback, ms }),
    });
    return { ...module.exports, advance: time => timers.filter(t => t.ms <= time).forEach(t => t.callback()) };
  };
}

test('Эмодзи и старые коды Clovlets используют один каталог и сохраняют исходный рисунок', () => {
  const { emojiById, customEmoji, customEmojiPattern, isSingleEmoji, emojiPacks } = fixture()();
  const emoji = new Set(Object.values(emojiPacks).flatMap(pack => pack.emojis));
  const graphemes = new Intl.Segmenter('ru');
  for (const item of emojiById.values()) {
    const { id, value } = item;
    assert.equal(customEmoji.get(value), item, id);
    if (item.packId === 'clovlets') assert.equal(customEmoji.get(item.unicode + '\u{E0102}'), item, id);
    assert.equal(customEmoji.get(value)?.src, item.src, id);
    assert.equal(emoji.has(value), item.categoryId !== 'archive', id);
    assert.equal([...graphemes.segment(value)].length, 1, id);
    assert.deepEqual([...('До' + value + 'после').split(customEmojiPattern)], ['До', value, 'после'], id);
    assert.ok(isSingleEmoji(value), id);
    assert.equal(isSingleEmoji(value + value), false, id);
  }
});

test('Размер зависит от числа графем, включая флаги, ZWJ и смешанные наборы', () => {
  const { emojiRun, emojiPacks } = fixture()();
  const cat = emojiPacks.clovlets.emojis[1];
  for (const list of [['👩🏽‍💻'], ['1️⃣', cat], [cat, '🇦🇲', '👍🏾']]) {
    assert.deepEqual([...emojiRun(list.join(''))], list);
  }
  for (const text of ['123', '👍👍👍👍', 'Привет ' + cat, '!', '']) assert.equal(emojiRun(text), undefined);
});

test('Прочтение синхронизируется с превью, текст и черновик переживают обновление', () => {
  const load = fixture();
  const store = load();
  const id = store.sendMessage('maxim', 'Проверка');
  store.saveDraft('vera', 'Новый абзац\nПродолжение');
  store.advance(1400);
  assert.equal(store.getChat('maxim').outgoing, 'read');
  const next = load();
  assert.equal(next.getDraft('vera'), 'Новый абзац\nПродолжение');
  assert.equal(next.getChat('maxim').lastMessage, 'Проверка');
  assert.notEqual(next.sendMessage('maxim', 'Ещё одно'), id);
});

test('Отказ записи истории сохраняет последнюю копию, повтор записывает всё без повторной отправки', () => {
  let full = false;
  const load = fixture({ fail: key => full && key.endsWith(':history:vera') });
  const store = load();
  store.clearHistory(['vera']);
  const first = store.sendMessage('vera', 'Первое');
  full = true;
  const second = store.sendMessage('vera', 'Второе');
  store.updateMessage('vera', second, { text: 'Обновлённое' });
  store.advance(1400);
  assert.equal(store.getMessages('vera').at(-1).messages.at(-1).status, 'sending');
  const list = s => Array.from(s.getMessages('vera').flatMap(g => g.messages), m => [m.id, m.text]);
  assert.equal(store.hasDialogSaveError('vera'), true);
  assert.equal(store.hasDialogSaveError('maxim'), false);
  assert.deepEqual(list(load()), [[first, 'Первое']]);
  store.retryDialogSave('vera');
  assert.equal(store.hasDialogSaveError('vera'), true);
  full = false;
  store.retryDialogSave('vera');
  assert.equal(store.hasDialogSaveError('vera'), false);
  assert.deepEqual(list(load()), [[first, 'Первое'], [second, 'Обновлённое']]);
  assert.deepEqual(list(store), list(load()));
  store.advance(1400);
  assert.equal(store.getMessages('vera').at(-1).messages.at(-1).status, 'read');
});

test('Ошибки черновика и индекса видны до успешного сохранения, очистка отменяет отложенную запись', () => {
  let full = false;
  const load = fixture({ fail: key => full && /:(index|draft:vera|history:vera)$/.test(key) });
  const store = load();
  store.saveDraft('vera', 'Первая версия');
  full = true;
  store.saveDraft('vera', 'Следующая');
  assert.equal(load().getDraft('vera'), 'Первая версия');
  assert.equal(store.hasDialogSaveError('vera'), true);
  store.sendMessage('vera', 'Сообщение');
  assert.equal(store.hasDialogSaveError('maxim'), true);
  full = false;
  store.retryDialogSave('vera');
  assert.equal(store.hasDialogSaveError('maxim'), false);
  assert.equal(load().getDraft('vera'), 'Следующая');
  assert.equal(load().getChat('vera').lastMessage, 'Сообщение');
  full = true;
  store.sendMessage('vera', 'Удалить');
  store.clearHistory(['vera']);
  full = false;
  store.retryDialogSave('vera');
  assert.equal(load().getMessages('vera').length, 0);
  assert.equal(load().getDraft('vera'), '');
});

test('При отсутствии или отставании индекса номера сообщений берутся с учётом всей истории', () => {
  for (const withIndex of [false, true]) {
    let full = !withIndex;
    const load = fixture({ fail: key => full && key.endsWith(':index') });
    const store = load();
    if (withIndex) store.sendMessage('maxim', 'До сбоя');
    full = true;
    const first = store.sendMessage('vera', 'Первое');
    const last = store.sendMessage('maxim', 'В другом чате');
    full = false;
    const next = load();
    const second = next.sendMessage('vera', 'Второе');
    assert.ok(Number(second) > Number(last));
    next.updateMessage('vera', second, { text: 'Правка' });
    next.deleteMessage('vera', second);
    assert.equal(next.getMessages('vera').at(-1).messages.at(-1).id, first);
    assert.equal(next.getChat('vera').lastMessage, 'Первое');
  }
});

test('Невидимый текст не отправляется, составные эмодзи и вложения без подписи сохраняются', () => {
  const store = fixture()();
  for (const text of [' ', '\u200b', ' \u200c\u200d\u2060\uFEFF\uFE0F\n']) {
    assert.equal(store.sendMessage('vera', text), undefined);
  }
  const text = '👩🏽‍💻 👨‍👩‍👧‍👦 ❤️';
  assert.ok(store.sendMessage('vera', text));
  assert.equal(store.getChat('vera').lastMessage, text);
  assert.ok(store.sendMessage('vera', '', undefined, { image: 'blob:example' }));
});

test('Удаление единственного сообщения очищает текст, время и статус', () => {
  const load = fixture();
  const store = load();
  store.clearHistory(['vera']);
  const id = store.sendMessage('vera', 'Удалить');
  store.deleteMessage('vera', id);
  store.advance(1400);
  for (const chat of [store.getChat('vera'), load().getChat('vera')]) {
    assert.equal(chat.time, '');
    assert.equal(chat.outgoing, undefined);
    assert.equal(chat.lastMessage, 'Пока нет сообщений');
  }
});

test('Блокировка запрещает отправку, разблокировка возвращает её', () => {
  const load = fixture();
  load().setBlockedMany(['vera'], true);
  const store = load();
  assert.equal(store.sendMessage('vera', 'Не пройдёт'), undefined);
  store.setBlockedMany(['vera'], false);
  assert.ok(store.sendMessage('vera', 'Разблокировано'));
});

test('Архивация и отметка прочтения меняют состояние только выбранного чата', () => {
  const load = fixture();
  const store = load();
  assert.equal(store.getMessages('vera')[0].messages.length, store.getChat('vera').unread);
  store.markRead('vera');
  store.markUnread(['vera']);
  store.setArchivedMany(['vera'], true);
  assert.equal(load().getChat('vera').archived, true);
  store.setArchivedMany(['vera'], false);
  assert.equal(load().getChat('vera').unread, 1);
  assert.equal(load().getChat('vera').archived, false);
});

test('Новая активность поднимает диалог, сохраняя порядок закреплённых чатов', () => {
  const load = fixture();
  const store = load();
  store.setPinnedMany(['maxim', 'vera'], true);
  store.movePinned('vera', -1);
  store.sendMessage('maxim', 'Проверка закрепления');
  store.receiveMessage('arseniy', { text: 'Новый ответ' });
  for (const data of [store, load()]) {
    const order = Array.from(data.getChats(), c => c.id);
    assert.deepEqual(order.slice(0, 4), ['favorites', 'vera', 'maxim', 'arseniy']);
  }
});

test('После очистки не восстанавливаются сообщения и черновики вкладок', () => {
  const load = fixture();
  const store = load();
  const keys = ['maxim', 'notes:maxim', 'info:maxim'];
  keys.forEach(key => store.saveDraft(key, 'Текст'));
  store.sendMessage('maxim', 'Скоро будет удалено');
  store.clearHistory(['maxim']);
  store.advance(6000);
  const next = load();
  assert.equal(next.getMessages('maxim').length, 0);
  keys.forEach(key => assert.equal(next.getDraft(key), ''));
});

test('После удаления нескольких сообщений в превью остаётся последнее из сохранённых', () => {
  const load = fixture();
  const store = load();
  const chat = 'vera';
  const ids = ['Первое', 'Второе', 'Третье'].map(text => store.sendMessage(chat, text));
  store.deleteMessages(chat, [ids[0], ids[2]]);
  store.advance(1400);
  const next = load();
  assert.equal(next.getChat(chat).lastMessage, 'Второе');
  assert.equal(next.getChat(chat).outgoing, 'read');
  assert.deepEqual(Array.from(next.getMessages(chat).flatMap(g => g.messages), m => m.id).filter(id => ids.includes(id)), [ids[1]]);
});

test('Поиск показывает последнее совпадение с границы слова, независимо от регистра', () => {
  const store = fixture()();
  store.sendMessage('vera', 'Психоанализ');
  store.sendMessage('vera', 'Здравствуйте. Я хотел бы попробовать психоанализ,\nесть вопрос.');
  assert.equal(store.latestMatchPreview('vera', ' ПСИХОАНАЛИЗ '), '…попробовать психоанализ, есть вопрос.');
  assert.equal(store.latestMatchPreview('vera', 'анализ'), '…психоанализ, есть вопрос.');
  assert.equal(store.latestMatchPreview('vera', '    '), undefined);
});

test('Карточки в Избранном открывают конкретное прохождение даже после обновления вкладки', () => {
  const load = fixture();
  const app = load();
  const complete = (answer, save) => {
    for (let i = 0; i < 7; i++) app.answerQuestion('gad7', i, answer);
    return app.finishRun('gad7', 7, '', save);
  };
  const first = complete(1, false);
  const second = complete(2, true);
  app.editTaskRun('choice', values => ({ ...values, text: { first: 'Личный ответ' } }));
  const task = app.finishTaskRun('choice', '', undefined, undefined, { comment: true, state: false });
  const next = load();
  const cards = next.getMessages('favorites').flatMap(group => group.messages).filter(m => m.testKind === 'passed');
  const ids = Array.from(cards, m => next.linkedResultId(m.buttons[0].href));
  assert.deepEqual(ids, [first.id, second.id, task.id]);
  assert.equal(next.findSelfResult(ids[0]).data.scales[0].score, 7);
  assert.equal(next.findSelfResult(ids[0]).answers, undefined);
  assert.equal(next.findSelfResult(ids[1]).data.scales[0].score, 14);
  assert.equal(next.findSelfResult(ids[1]).answers[0], 2);
  assert.equal(next.findTaskResult(ids[2]).values.text.first, 'Личный ответ');
  assert.equal(next.findTaskResult(ids[2]).options.state, false);
  assert.equal(next.getTaskRun('choice').startedAt, undefined);
  assert.equal(next.findTaskResult(ids[2]).info.duration, task.info.duration);
  assert.ok(!JSON.stringify(cards).includes('Личный ответ'));
  next.deleteMessage('favorites', cards[0].id);
  assert.equal(next.findSelfResult(first.id), undefined);
  const reopened = load();
  assert.equal(reopened.findSelfResult(first.id), undefined);
  assert.equal(reopened.findSelfResult(second.id).data.scales[0].score, 14);
});

test('После обновления сохраняются порядок вопросов и позиция, после завершения черновик удаляется', () => {
  const load = fixture();
  const app = load();
  const options = { form: '', saveBlank: false, shuffle: true };
  const order = app.questionOrder('gad7', 7, true);
  app.answerQuestion('gad7', order[0], 3, options);
  app.rememberQuestion('gad7', order[1]);
  const next = load();
  assert.deepEqual(Array.from(next.questionOrder('gad7', 7, true)), Array.from(order));
  const run = next.getRun('gad7');
  assert.equal(run.position, order[1]);
  assert.equal(run.settings.saveBlank, false);
  assert.equal(run.answers[order[0]], 3);
  assert.equal(next.finishRun('gad7', 7, '', false), undefined);
  for (const q of order.slice(1)) next.answerQuestion('gad7', q, 3, options);
  const result = next.finishRun('gad7', 7, '', false);
  const finished = load();
  assert.equal(finished.findSelfResult(result.id).data.scales[0].score, 21);
  assert.equal(finished.findSelfResult(result.id).answers, undefined);
  assert.equal(finished.getRun('gad7').startedAt, undefined);
});

test('Черновик задания сохраняет абзацы, шаг и параметры, сброс удаляет только выбранную попытку', () => {
  const load = fixture();
  const app = load();
  const text = 'Первая строка\n\nПродолжение';
  app.editTaskRun('choice', values => ({ ...values, text: { first: text } }), 'first', 0,
    { form: '', comment: false, state: true, singlePage: false, examples: true });
  app.setTaskRunStep('choice', 'second', ['comment']);
  app.answerQuestion('gad7', 1, 2);
  const next = load();
  const run = next.getTaskRun('choice');
  assert.equal(run.values.text.first, text);
  assert.equal(run.step, 'second');
  assert.deepEqual(Array.from(run.passed), ['comment']);
  assert.equal(run.settings.comment, false);
  next.resetRun('gad7');
  const reset = load();
  assert.equal(reset.getRun('gad7').answers[1], undefined);
  assert.equal(reset.getTaskRun('choice').values.text.first, text);
  reset.resetTaskRun('choice');
  assert.equal(load().getTaskRun('choice').startedAt, undefined);
});

test('Бланки всех тестов совпадают с настройками и дают численные баллы по всем шкалам', () => {
  const app = fixture()();
  const info = { date: '01.01.2026', time: '10:00–10:01', duration: '1 мин.' };
  const limits = { gad7: 21, phq9: 27, bdi: 63, scl90: 4 };
  for (const item of app.LIBRARY) {
    const { questions } = app.testBlank(item.id);
    const settings = app.testSettings(item);
    assert.equal(settings.questions, questions.length, item.id);
    for (const form of settings.forms ?? ['']) {
      for (const last of [false, true]) {
        const answers = questions.map(q => last ? q.answers.length - 1 : 0);
        const data = app.conclusionFromAnswers(item.id, answers, form, info);
        if (item.id in limits) assert.equal(data.scales[0].score, last ? limits[item.id] : 0, item.id);
        assert.ok(data.scales.length && data.scales.every(s => Number.isFinite(s.score)), item.id);
      }
    }
  }
});

test('При недоступном хранилище ввод остаётся в памяти без ложного подтверждения записи', () => {
  const load = fixture({ writable: false });
  const app = load();
  app.answerQuestion('gad7', 0, 3);
  assert.equal(app.getRun('gad7').unsaved, true);
  assert.equal(app.getRun('gad7').answers[0], 3);
  const saved = app.editTaskRun('choice', values => ({ ...values, text: { first: 'Ответ' } }));
  assert.equal(saved, false);
  assert.equal(app.getTaskRun('choice').values.text.first, 'Ответ');
  assert.equal(load().getRun('gad7').startedAt, undefined);
});

const favoriteCards = app => app.getMessages('favorites').flatMap(group => group.messages);
const edit = (app, key, first) => app.editTaskRun(key, values => ({ ...values, text: { first } }));

for (const part of [':result:', ':history:favorites']) {
  test('Отказ записи ' + part + ' сохраняет ответы до успешного повтора без лишних карточек', () => {
    let fail = true;
    const load = fixture({ fail: key => fail && key.includes(part) });
    const app = load();
    for (let i = 0; i < 7; i++) app.answerQuestion('gad7', i, 1);
    edit(app, 'choice', 'Не потерять');
    assert.equal(app.finishRun('gad7', 7, '', true), undefined);
    assert.ok(app.finishTaskRun('choice', '').error);
    for (const tab of [app, load()]) {
      assert.equal(Object.keys(tab.getRun('gad7').answers).length, 7);
      assert.equal(tab.getTaskRun('choice').values.text.first, 'Не потерять');
      assert.equal(favoriteCards(tab).filter(m => m.testKind === 'passed').length, 0);
    }
    fail = false;
    const testResult = app.finishRun('gad7', 7, '', true);
    const taskResult = app.finishTaskRun('choice', '');
    app.retryDialogSave('favorites');
    const after = load();
    assert.equal(favoriteCards(after).filter(m => m.testKind === 'passed').length, 2);
    assert.equal(after.findSelfResult(testResult.id).data.scales[0].score, 7);
    assert.equal(after.findTaskResult(taskResult.id).values.text.first, 'Не потерять');
    assert.equal(after.getRun('gad7').startedAt, undefined);
    assert.equal(after.getTaskRun('choice').startedAt, undefined);
  });
}

test('Удаление карточки сразу обновляет результаты и сравнение при следующем прохождении', () => {
  const app = fixture()();
  const complete = value => {
    for (let i = 0; i < 7; i++) app.answerQuestion('gad7', i, value);
    return app.finishRun('gad7', 7, '', true);
  };
  const first = complete(1);
  edit(app, 'choice', 'Текст');
  const task = app.finishTaskRun('choice', '');
  app.deleteMessages('favorites', favoriteCards(app).slice(-2).map(m => m.id));
  assert.equal(app.findSelfResult(first.id), undefined);
  assert.equal(app.findTaskResult(task.id), undefined);
  assert.equal(complete(2).previous, undefined);
});

function browserTabs(fail = () => false) {
  const values = new Map();
  const localStorage = {
    get length() { return values.size; },
    key: i => Array.from(values.keys())[i] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (fail(key)) throw new Error('Storage unavailable');
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
  return { open: () => fixture({ localStorage })(), localStorage };
}
const assign = (app, task = 'smer') => app.sendMessage('favorites', task, undefined,
  { task, toSelf: true, taskOptions: { permanent: { days: 7 } } });

test('Две заранее открытые вкладки сохраняют разные назначения, черновики и записи', () => {
  const { open } = browserTabs();
  const a = open(), b = open();
  const x = assign(a), y = assign(b, 'worry');
  assert.ok(x && y);
  assert.notEqual(x, y);
  const c = open(), d = open();
  assert.equal(favoriteCards(c).filter(m => m.toSelf).length, 2);
  assert.ok(edit(c, 'assignment:' + x, 'Первая'));
  const r = c.finishTaskRun('smer', '1', x);
  assert.ok(r.id);
  assert.ok(edit(d, 'assignment:' + y, 'Вторая'));
  const peek = open();
  assert.equal(peek.findTaskResult(r.id).values.text.first, 'Первая');
  assert.equal(peek.getTaskRun('assignment:' + y).values.text.first, 'Вторая');
  const t = d.finishTaskRun('worry', '1', y);
  assert.ok(t.id);
  assert.notEqual(r.id, t.id);
  const end = open();
  const cards = favoriteCards(end).filter(m => m.assignment);
  assert.equal(cards.length, 2);
  assert.equal(new Set(cards.map(m => m.id)).size, 2);
  for (const card of cards) {
    const result = end.findTaskResult(end.linkedResultId(card.buttons[0].href));
    assert.equal(result.assignment, card.assignment);
    assert.equal(end.getTaskRun('assignment:' + card.assignment).startedAt, undefined);
  }
});

test('Устаревшая вкладка не стирает чужой черновик и не создаёт вторую запись', () => {
  const { open } = browserTabs();
  const id = assign(open()), key = 'assignment:' + id;
  const a = open(), b = open();
  assert.ok(edit(a, key, 'Оригинал'));
  assert.equal(edit(b, key, 'Другая версия'), false);
  assert.ok(b.finishTaskRun('smer', '1', id).error);
  assert.equal(open().getTaskRun(key).values.text.first, 'Оригинал');
  const stale = open();
  assert.ok(a.finishTaskRun('smer', '1', id).id);
  assert.ok(stale.finishTaskRun('smer', '1', id).error);
  assert.equal(favoriteCards(open()).filter(m => m.assignment === id).length, 1);
});

test('При отказе записи в журнал нет ложного назначения, после повтора карточка одна', () => {
  let fail = true;
  const { open } = browserTabs(() => fail);
  const app = open();
  assert.equal(assign(app), undefined);
  assert.equal(favoriteCards(app).filter(m => m.toSelf).length, 0);
  fail = false;
  const id = assign(app), key = 'assignment:' + id;
  edit(app, key, 'Запись');
  fail = true;
  assert.ok(app.finishTaskRun('smer', '1', id).error);
  assert.equal(open().getTaskRun(key).values.text.first, 'Запись');
  fail = false;
  const result = app.finishTaskRun('smer', '1', id);
  const next = open();
  assert.equal(next.findTaskResult(result.id).record, 1);
  assert.equal(favoriteCards(next).filter(m => m.assignment === id).length, 1);
});

test('Действия по назначениям из двух вкладок сохраняются в журнале клиента', () => {
  const { open } = browserTabs();
  const a = open(), b = open();
  a.logStep('task', 'smer', 'sent', { permanent: {}, assignment: 'first' });
  b.logStep('task', 'worry', 'sent', { permanent: {}, assignment: 'second' });
  a.logStep('test', 'gad7', 'sent');
  const sent = open().readClientData().activity.filter(item => item.assignment);
  assert.deepEqual(Array.from(sent, item => item.assignment).sort(), ['first', 'second']);
  assert.equal(new Set(sent.map(item => item.id)).size, 2);
});

test('Черновик и сообщения старого формата открываются, завершённый черновик не воскресает', () => {
  const { open, localStorage } = browserTabs();
  const key = 'assignment:1042';
  const base = open().getTaskRun(key);
  const draft = { ...base, startedAt: Date.now(), values: { ...base.values, text: { first: 'Сохранено в v1' } } };
  localStorage.setItem('seans-task-journal-v1', JSON.stringify({ drafts: [[key, draft]], results: [] }));
  localStorage.setItem('seans-task-journal-messages-v1', JSON.stringify({ favorites: {
    1042: { id: '1042', task: 'smer', text: 'Старый дневник', taskOptions: { permanent: {} }, toSelf: true, from: 'me' },
  } }));
  const a = open();
  const first = a.finishTaskRun('smer', '1', '1042');
  assert.equal(first.values.text.first, 'Сохранено в v1');
  const b = open();
  assert.equal(b.getTaskRun(key).startedAt, undefined);
  assert.ok(edit(b, key, 'Следующая запись'));
  const second = b.finishTaskRun('smer', '1', '1042');
  assert.equal(second.record, 2);
  const c = open();
  assert.equal(c.findTaskResult(first.id).values.text.first, 'Сохранено в v1');
  assert.equal(c.findTaskResult(second.id).values.text.first, 'Следующая запись');
  assert.equal(c.getTaskRun(key).startedAt, undefined);
});

test('После закрытия или удаления назначения другая вкладка не принимает записи', () => {
  const { open } = browserTabs();
  const a = open(), id = assign(a), b = open();
  edit(b, 'assignment:' + id, 'Запись');
  a.setAssignmentClosed('favorites', id, true);
  assert.equal(b.finishTaskRun('smer', '1', id).error, 'Приём записей завершён');
  a.deleteMessage('favorites', id);
  assert.equal(b.finishTaskRun('smer', '1', id).error, 'Назначение недоступно');
});

test('Стикер сохраняется, пересылается и не заменяет черновик. Произвольные ссылки не принимаются', () => {
  const load = fixture();
  const store = load();
  const sticker = 'clovlets/cat';
  store.saveDraft('vera', 'Черновик');
  assert.equal(store.sendMessage('vera', '', undefined, { sticker: 'https://example.org/cat' }), undefined);
  const replyTo = store.sendMessage('vera', 'Привет');
  const id = store.sendMessage('vera', '', replyTo, { sticker });
  assert.ok(id);
  store.advance(1400);
  const next = load();
  const message = next.getMessages('vera').at(-1).messages.at(-1);
  assert.equal(message.id, id);
  assert.equal(message.sticker, undefined);
  assert.equal(message.replyTo, replyTo);
  assert.equal(message.text, next.emojiById.get(sticker).value);
  assert.equal(next.getChat('vera').lastMessage, message.text);
  assert.equal(next.getDraft('vera'), 'Черновик');
  next.forwardMessage(['favorites'], message, 'Вы');
  const copy = next.getMessages('favorites').at(-1).messages.at(-1);
  assert.equal(copy.sticker, undefined);
  assert.equal(copy.text, message.text);
  assert.equal(copy.forwarded, 'Вы');
});

test('Единый каталог — уникальные коды, локальные файлы и лимиты веса', async () => {
  const { readFile } = await import('node:fs/promises');
  const stills = emojiStills();
  const { emojiById, emojiPacks, customEmoji } = fixture()();
  const active = Object.values(emojiPacks).flatMap(pack => pack.items);
  assert.equal(new Set(active.map(item => item.id)).size, active.length);
  for (const item of emojiById.values()) {
    assert.equal(customEmoji.get(item.value), item);
    assert.ok(item.categoryId && item.packId && Array.isArray(item.keywords));
    assert.equal(item.animated, item.duration > 0);
    assert.ok(item.duration <= 3000);
    for (const src of new Set([item.preview, item.src])) {
      assert.match(src, /^\.\/packs\/[\w-]+\/(still\/)?[\w-]+\.(svg|lottie|webp)$/);
      const file = stills.get(src.slice(2)) ?? await readFile('public/' + src);
      if (item.animated && src === item.preview && src.endsWith('.svg')) {
        assert.doesNotMatch(file.toString(), /@keyframes|animation:|<animate/);
      }
      const limit = src.endsWith('webp') ? (src === item.src && item.animated ? 256 : 32) : 64;
      assert.ok(file.length <= limit * 1024, src);
      if (src.includes('.svg')) assert.match(file.toString(), /viewBox="0 0 512 512"/);
      if (src.endsWith('webp')) {
        assert.equal(file.toString('ascii', 8, 12), 'WEBP');
        const type = file.toString('ascii', 12, 16);
        const size = type === 'VP8X' ? [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1]
          : type === 'VP8L' ? [(file.readUInt32LE(21) & 16383) + 1, ((file.readUInt32LE(21) >>> 14) & 16383) + 1]
          : [file.readUInt16LE(26), file.readUInt16LE(28)];
        assert.deepEqual(size, [512, 512], src);
      }
    }
  }
});

test('История до объединения форматов восстанавливается без подмены рисунка и подписи в тексте', () => {
  const load = fixture();
  const old = load();
  const chat = old.getChat('vera');
  const message = { id: '98', from: 'me', time: '10:00', sticker: 'clovlets/cat', text: 'Стикер · Котик' };
  old.persistDialogs([chat], { vera: [{ label: 'Сегодня', messages: [message] }] }, 100);
  const next = load();
  const restored = next.getMessages('vera')[0].messages[0];
  assert.equal(restored.text, next.emojiById.get('clovlets/cat').value);
  assert.equal(next.getChat('vera').lastMessage, restored.text);
  assert.equal(restored.sticker, undefined);
  assert.equal(restored.id, '98');
});
