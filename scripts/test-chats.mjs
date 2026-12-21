import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const bundle = await build({
  stdin: { contents: "export * from './src/data/chatStore'; export * from './src/data/chatSession';", resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'chat-fixtures', setup(builder) {
    builder.onLoad({ filter: /\.(webp|png|jpe?g|svg)$/ }, () => ({ contents: "export default 'asset';" }));
    builder.onLoad({ filter: /data\/profile\.ts$/ }, () => ({ contents: "export const getProfileName = () => 'Тест';" }));
  } }],
});

function fixture() {
  const values = new Map();
  const sessionStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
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
