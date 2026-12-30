// Проверка папок чипсов: начальный состав, названия, создание и отмена пустой папки, порядок, уведомления: npm run test:folders
// Хранилище папок не зависит от экранов, поэтому собирается esbuild и запускается в Node как есть.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
const esbuild = require('esbuild');

const built = esbuild.buildSync({
  stdin: {
    contents: `
      export * from './src/data/folders';
      export { collectionPaint, chipBlue, chipGreen } from './src/components/Chip/collectionPaint';
      export { CHATS } from './src/data/chats';
      export { LIBRARY, TASK_LIBRARY } from './src/data/library';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.css': 'empty' },
  logLevel: 'error',
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seans-folders-'));
const file = path.join(dir, 'bundle.mjs');
fs.writeFileSync(file, built.outputFiles[0].text);
const lib = await import(pathToFileURL(file).href);
fs.rmSync(dir, { recursive: true, force: true });

const { FOLDER_NAME_MAX, NEW_FOLDER_NAME, cleanFolderName, getFolder, getFolders, createFolder, isFreshFolder, discardUntouchedFolder } = lib;
const { renameFolder, setFolderItems, removeFromFolder, toggleFolderMuted, moveFolderSection, deleteFolder } = lib;
const { CHATS, LIBRARY, TASK_LIBRARY } = lib;

const names = (scope, ids) => ids.map((id) => getFolder(scope, id)?.name);
/** Порядок чипсов раздела: адреса папок слева направо */
const row = (scope) => getFolders(scope).map((f) => f.id);

test('начальные папки собраны из прежних категорий, «Избранное» в них не попадает', () => {
  assert.deepEqual(getFolder('chats', 'clients').ids, CHATS.filter((c) => c.category === 'clients').map((c) => c.id));
  assert.deepEqual(getFolder('chats', 'colleagues').ids, CHATS.filter((c) => c.category === 'colleagues' || c.extraCategories?.includes('colleagues')).map((c) => c.id));
  for (const id of ['clients', 'colleagues', 'seminars']) assert.ok(!getFolder('chats', id).ids.includes('favorites'));
  assert.deepEqual(names('chats', ['clients', 'colleagues', 'seminars']), ['Клиенты', 'Коллеги', 'Семинар']);
  assert.deepEqual(names('tests', ['training', 'svo']), ['Тренинг', 'СВО']);
  assert.deepEqual(names('tasks', ['practice', 'hospital']), ['Практика', 'Больница']);
  assert.deepEqual(getFolder('tests', 'training').ids, LIBRARY.filter((t) => t.categories.includes('training')).map((t) => t.id));
  assert.deepEqual(getFolder('tasks', 'practice').ids, TASK_LIBRARY.filter((t) => t.categories.includes('practice')).map((t) => t.id));
  for (const folder of [...getFolders('tests'), ...getFolders('tasks')]) assert.ok(folder.ids.length > 0, `папка «${folder.name}» не пустая`);
  assert.equal(getFolder('chats', 'clients').muted, false);
  assert.deepEqual(row('chats'), ['clients', 'colleagues', 'seminars'], 'порядок прежних категорий');
  assert.deepEqual(row('tests'), ['training', 'svo']);
  assert.deepEqual(row('tasks'), ['practice', 'hospital']);
});

test('название: лишние пробелы убираются, длина не больше 16, пустое не годится', () => {
  assert.equal(FOLDER_NAME_MAX, 16);
  assert.equal(cleanFolderName('  Практика  '), 'Практика');
  assert.equal(cleanFolderName('  a   b\t c '), 'a b c');
  assert.equal(cleanFolderName('Очень длинное название папки'), 'Очень длинное на');
  assert.equal(cleanFolderName('x'.repeat(40)).length, 16);
  assert.equal(cleanFolderName('abcdefghijklmno pqrs'), 'abcdefghijklmno', 'пробел на границе среза не остаётся');
  assert.equal(cleanFolderName('   '), '');
  assert.equal(cleanFolderName(''), '');
});

test('новая папка: в конце ряда, пустая, у каждого раздела своя', () => {
  const id = createFolder('chats');
  assert.match(id, /^folder-\d+$/);
  const folder = getFolder('chats', id);
  assert.deepEqual({ name: folder.name, ids: folder.ids, muted: folder.muted }, { name: NEW_FOLDER_NAME, ids: [], muted: false });
  assert.equal(getFolder('tests', id), undefined, 'в другом разделе её нет');
  assert.equal(row('chats').at(-1), id, 'встала в конец ряда');
  const second = createFolder('chats');
  assert.notEqual(second, id, 'номера не повторяются');
  assert.deepEqual(row('chats').slice(-2), [id, second]);
  deleteFolder('chats', id);
  deleteFolder('chats', second);
  assert.equal(getFolder('chats', id), undefined);
  assert.deepEqual(row('chats'), ['clients', 'colleagues', 'seminars']);
});

test('нетронутая новая папка при выходе убирается, тронутая остаётся', () => {
  const untouched = createFolder('tests');
  assert.equal(isFreshFolder(untouched), true);
  discardUntouchedFolder('tests', untouched);
  assert.equal(getFolder('tests', untouched), undefined, 'пустая «Новая папка» убрана');
  assert.equal(isFreshFolder(untouched), false);

  const emptyName = createFolder('tests');
  renameFolder('tests', emptyName, '   ');
  assert.equal(isFreshFolder(emptyName), true, 'пустое название папку «тронутой» не делает');
  assert.equal(getFolder('tests', emptyName).name, NEW_FOLDER_NAME, 'и название не меняет');
  discardUntouchedFolder('tests', emptyName);
  assert.equal(getFolder('tests', emptyName), undefined);

  for (const touch of [
    (id) => renameFolder('tests', id, 'Скрининг'),
    (id) => setFolderItems('tests', id, [LIBRARY[0].id]),
    (id) => removeFromFolder('tests', id, LIBRARY[0].id),
  ]) {
    const id = createFolder('tests');
    touch(id);
    assert.equal(isFreshFolder(id), false);
    discardUntouchedFolder('tests', id);
    assert.ok(getFolder('tests', id), 'папка осталась');
    deleteFolder('tests', id);
  }
  discardUntouchedFolder('tests', 'training');
  assert.ok(getFolder('tests', 'training'), 'обычные папки отмена не трогает');
  assert.deepEqual(row('tests'), ['training', 'svo']);
});

test('переименование и состав папки', () => {
  const id = createFolder('chats');
  renameFolder('chats', id, '  Супервизии   группа  ');
  assert.equal(getFolder('chats', id).name, 'Супервизии групп', 'пробелы схлопнуты, длина 16');
  setFolderItems('chats', id, ['maxim', 'vera']);
  assert.deepEqual(getFolder('chats', id).ids, ['maxim', 'vera']);
  removeFromFolder('chats', id, 'maxim');
  assert.deepEqual(getFolder('chats', id).ids, ['vera']);
  removeFromFolder('chats', id, 'nobody');
  assert.deepEqual(getFolder('chats', id).ids, ['vera'], 'чужого в папке нет — ничего не меняется');
  renameFolder('chats', 'no-such-folder', 'X');
  setFolderItems('chats', 'no-such-folder', ['maxim']);
  removeFromFolder('chats', 'no-such-folder', 'maxim');
  deleteFolder('chats', id);
});

test('другие папки и разделы при правке не пересоздаются', () => {
  const clients = getFolder('chats', 'clients');
  const training = getFolder('tests', 'training');
  const id = createFolder('chats');
  renameFolder('chats', id, 'Новости');
  assert.equal(getFolder('chats', 'clients'), clients, 'соседняя папка — тот же объект');
  assert.equal(getFolder('tests', 'training'), training, 'папка другого раздела — тот же объект');
  assert.notEqual(getFolder('chats', id), undefined);
  deleteFolder('chats', id);
});

test('уведомления папки переключаются и возвращают новое состояние', () => {
  assert.equal(toggleFolderMuted('chats', 'clients'), true);
  assert.equal(getFolder('chats', 'clients').muted, true);
  assert.equal(toggleFolderMuted('chats', 'clients'), false);
  assert.equal(getFolder('chats', 'clients').muted, false);
  assert.equal(toggleFolderMuted('chats', 'no-such-folder'), false);
});

test('порядок чипсов: шаг вверх и вниз, на краях ничего не происходит', () => {
  moveFolderSection('chats', 'clients', 1);
  assert.deepEqual(row('chats'), ['colleagues', 'clients', 'seminars'], 'вниз');
  moveFolderSection('chats', 'seminars', -1);
  assert.deepEqual(row('chats'), ['colleagues', 'seminars', 'clients'], 'вверх');
  const before = getFolders('chats');
  moveFolderSection('chats', 'all', -1);
  moveFolderSection('chats', 'clients', 1);
  assert.equal(getFolders('chats'), before, 'за первое и последнее место не уходит, ряд не пересоздаётся');
  moveFolderSection('chats', 'no-such-folder', 1);
  assert.equal(getFolders('chats'), before);
  const folder = getFolder('chats', 'seminars');
  moveFolderSection('chats', 'seminars', 1);
  assert.equal(getFolder('chats', 'seminars'), folder, 'сама папка при сдвиге остаётся тем же объектом');
  // вернуть как было: клиенты, коллеги, семинары
  moveFolderSection('chats', 'clients', -1);
  moveFolderSection('chats', 'clients', -1);
  assert.deepEqual(row('chats'), ['clients', 'colleagues', 'seminars']);
  assert.deepEqual(row('tests'), ['training', 'svo'], 'другие разделы не затронуты');
});

test('удаление: папка исчезает, повторное удаление безвредно, содержимое раздела не страдает', () => {
  const id = createFolder('chats');
  setFolderItems('chats', id, ['vera']);
  deleteFolder('chats', id);
  assert.equal(getFolder('chats', id), undefined);
  deleteFolder('chats', id);
  assert.deepEqual(getFolder('chats', 'clients').ids.includes('vera'), true, 'чат остался в своей исходной папке');
  assert.ok(CHATS.some((c) => c.id === 'vera'), 'и в списке чатов');
});

test('системные разделы можно переставлять вместе с папками, порядок разделов независим', () => {
  const { getFolderSections } = lib;
  const chats = getFolderSections('chats');
  const start = getFolderSections('tests');
  assert.ok(!start.includes('recent'));
  assert.ok(!getFolderSections('tasks').includes('recent'));
  moveFolderSection('tests', 'all', 1);
  moveFolderSection('tests', 'training', -1);
  assert.deepEqual(getFolderSections('tests'), ['favorites', 'training', 'all', 'svo']);
  moveFolderSection('tests', 'filter', 1);
  assert.deepEqual(getFolderSections('tests'), ['favorites', 'training', 'all', 'svo']);
  const id = createFolder('tests');
  assert.equal(getFolderSections('tests').at(-1), id);
  moveFolderSection('tests', id, -1);
  deleteFolder('tests', id);
  assert.equal(getFolderSections('tests').includes(id), false);
  assert.equal(getFolderSections('chats'), chats);
  moveFolderSection('tests', 'training', 1);
  moveFolderSection('tests', 'all', -1);
  assert.deepEqual(getFolderSections('tests'), start);
});

test('сборники заданий: оформление сохраняется после изменения состава, сброс заливки не меняет другие цвета', () => {
  const id = createFolder('tasks');
  const current = () => getFolder('tasks', id);
  assert.equal(current().name, 'Новый сборник');
  lib.setFolderPaint('tasks', id, { color: '#778899', ink: '#FFFFFF', badge: '#000000', badgeInk: '#FFD700' });
  discardUntouchedFolder('tasks', id);
  setFolderItems('tasks', id, ['smer']);
  assert.equal(current().color, '#778899');
  lib.setFolderPaint('tasks', id, { color: undefined });
  assert.equal(current().color, undefined);
  assert.equal(current().ink, '#FFFFFF');
  assert.equal(current().badgeInk, '#FFD700');
  lib.setFolderPaint('tasks', id, { badgeInk: undefined });
  assert.equal(current().badgeInk, undefined);
  assert.equal(current().badge, '#000000');
  assert.deepEqual(current().ids, ['smer']);
  deleteFolder('tasks', id);
});

test('рекомендованные сборники добавляются с доступными заданиями и допускают правки', () => {
  const available = new Set(TASK_LIBRARY.map(item => item.id));
  assert.deepEqual(lib.TASK_RECOMMENDED.map(item => item.name), ['Диагностика', 'Тревожность', 'Долженствования']);
  for (const { name, ids } of lib.TASK_RECOMMENDED) {
    assert.ok(ids.length && ids.every(id => available.has(id)));
    const id = lib.addFolderWith('tasks', name, ids);
    assert.equal(getFolder('tasks', id).name, name);
    removeFromFolder('tasks', id, ids[0]);
    assert.deepEqual(getFolder('tasks', id).ids, ids.slice(1));
    deleteFolder('tasks', id);
  }
});

test('рекомендации тестов содержат только доступные тесты и не дублируют начальные папки', () => {
  const available = new Set(LIBRARY.map(test => test.id));
  const names = new Set(getFolders('tests').map(folder => folder.name));
  for (const { name, ids } of lib.TEST_RECOMMENDED) {
    assert.equal(cleanFolderName(name), name);
    assert.ok(!names.has(name));
    names.add(name);
    assert.ok(ids.length > 0 && ids.every(id => available.has(id)));
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('чипс и образец папки считают только непрочитанные диалоги вне архива', () => {
  const chats = [
    { id: 'a', unread: 10 }, { id: 'b', unread: 1 }, { id: 'c', unread: 0 },
    { id: 'd', unread: 5, archived: true }, { id: 'e', unread: 2, favorites: true },
  ];
  assert.equal(lib.unreadInFolder(chats, getFolder('chats', 'all')), 2);
  assert.equal(lib.unreadInFolder(chats, { id: 'local', ids: ['a', 'c', 'd', 'e'] }), 1);
});

test('чипсы папок и сборников используют цвета фильтров и после ручного выбора зелёного', () => {
  const { chipBlue, chipGreen, collectionPaint } = lib;
  assert.equal(chipGreen.color, 'var(--picked-fill)');
  assert.equal(chipGreen.ink, 'var(--picked-ink)');
  assert.equal(chipGreen.badge, 'var(--picked-badge)');
  assert.equal(chipBlue.badge, 'var(--accent-gradient-badge)');
  for (const paint of [{}, chipGreen, { badge: chipGreen.badge }]) {
    const { active, inactive } = collectionPaint(paint);
    assert.deepEqual(active, chipGreen);
    assert.deepEqual(inactive, chipBlue);
  }
  assert.deepEqual(collectionPaint({ color: chipBlue.color }).active, chipBlue);
  assert.equal(collectionPaint({ badgeInk: '#001122' }).active.badgeInk, '#001122');
});
