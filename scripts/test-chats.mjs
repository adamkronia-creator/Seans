import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const bundle = await build({
  stdin: { contents: `
    export * from './src/data/chatStore';
    export { testBlank } from './src/data/testBlank';
    export { testSettings } from './src/data/testSettings';
    export { LIBRARY } from './src/data/library';
    export * from './src/data/chatSession';
    export { linkedResultId } from './src/data/resultLinks';
    export { answerQuestion, finishRun, findSelfResult, getRun, questionOrder, rememberQuestion, resetRun, conclusionFromAnswers } from './src/data/selfTest';
    export { editTaskRun, finishTaskRun, findTaskResult, getTaskRun, setTaskRunStep, resetTaskRun } from './src/data/selfTask';
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'chat-fixtures', setup(builder) {
    builder.onLoad({ filter: /\.(webp|png|jpe?g|svg)$/ }, () => ({ contents: "export default 'asset';" }));
    builder.onLoad({ filter: /data\/profile\.ts$/ }, () => ({ contents: "export const getProfileName = () => 'Тест';" }));
  } }],
});

function fixture({ writable = true, fail = () => false } = {}) {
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
      module, sessionStorage, setTimeout: (callback, ms) => timers.push({ callback, ms }),
    });
    return { ...module.exports, advance: time => timers.filter(t => t.ms <= time).forEach(t => t.callback()) };
  };
}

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
