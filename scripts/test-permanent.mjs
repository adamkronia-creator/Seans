// Проверка постоянных заданий: правила назначения, записи клиента в журнале и то, как они попадают во вкладку «Задания»,
// «Историю» и «События»: npm run test:permanent
// Журнал и тексты не зависят от React-компонентов, поэтому собираются esbuild и запускаются в Node как есть.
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
      export * from './src/data/taskValues';
      export * from './src/data/activityTime';
      export { currentTaskDraft, variantSection } from './src/data/taskSettings';
      export * from './src/data/taskJournal';
      export { TASKS } from './src/data/taskContent';
      export * from './src/data/resultLinks';
      export * from './src/data/clientStore';
      export { findClientTaskResult } from './src/data/clientTaskResults';
      export { findClientResult } from './src/data/clientResults';
      export * from './src/data/waiting';
      export * from './src/data/resultGlance';
      export { conclusionFromAnswers } from './src/data/testScoring';
      export { conclusionFor, levelsOf } from './src/data/conclusions';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  loader: { '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.css': 'empty' },
  logLevel: 'error',
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seans-permanent-'));
const file = path.join(dir, 'bundle.mjs');
fs.writeFileSync(file, built.outputFiles[0].text);
const lib = await import(pathToFileURL(file).href);
fs.rmSync(dir, { recursive: true, force: true });

const { limitText, recordsText, permanentNote, PERMANENT_LIMITS, recordRef, clientResultId, clientResultPath } = lib;
const { itemsWithStatus, readClientData, logStep, historyEvents, appEvents, findClientTaskResult } = lib;

const tasksBy = (status) => itemsWithStatus(readClientData(), 'task').filter((t) => t.status === status);

test('тексты правил: «Всего записей» и счётчик записей', () => {
  assert.equal(limitText(), 'Без лимита');
  assert.equal(limitText(0), 'Без лимита');
  assert.deepEqual([1, 3, 5, 10, 11, 21].map((n) => limitText(n)), ['1 запись', '3 записи', '5 записей', '10 записей', '11 записей', '21 запись']);
  assert.equal(recordsText(2, 10), 'Записей: 2 из 10');
  assert.equal(recordsText(2), 'Записей: 2');
  assert.equal(permanentNote({ limit: 10 }), 'Задание постоянное: выполняйте его снова, когда это нужно. Всего записей: 10.');
  assert.equal(permanentNote({}), 'Задание постоянное: выполняйте его снова, когда это нужно.');
  assert.equal(PERMANENT_LIMITS[0], 0, 'первый вариант — без лимита');
  assert.deepEqual([...PERMANENT_LIMITS].slice(1), [...PERMANENT_LIMITS].slice(1).sort((a, b) => a - b), 'варианты по возрастанию');
});

test('номер результата записи: «<чат>-<задание>-r<N>» и адрес экрана', () => {
  assert.equal(recordRef('smer', 2), 'smer-r2');
  assert.equal(clientResultId('maxim', recordRef('smer', 2)), 'maxim-smer-r2');
  assert.equal(clientResultPath('maxim', recordRef('smer', 2)), '/chat/maxim/result/maxim-smer-r2');
});

test('у Максима дневник СМЭР постоянный: в «Постоянных» с числом записей, записи — среди завершённых', () => {
  const permanent = tasksBy('permanent');
  // «Назначенное» задание (Поиск доказательств) стоит там же: назначенное и постоянное — одно и то же
  assert.deepEqual(permanent.map((t) => [t.id, t.description]), [['evidence', 'Проверка беспокоящей мысли'], ['smer', 'Записей: 2 из 10']]);
  const done = tasksBy('done');
  // Новые сверху: запись 2, запись 1, затем прежние задания
  assert.deepEqual(done.slice(0, 2).map((t) => [t.id, t.description]), [['smer-r2', 'Запись 2'], ['smer-r1', 'Запись 1']]);
  assert.ok(done.slice(2).every((t) => !/^smer/.test(t.id)), 'после записей — прежние задания');
  // По карточке записи открывается её результат
  for (const t of done.slice(0, 2)) {
    const result = findClientTaskResult(clientResultId('maxim', t.id));
    assert.ok(result, `${t.id}: результат есть`);
    assert.equal(result.taskId, 'smer');
    assert.equal(result.record, Number(t.id.slice(-1)));
  }
  // Раздела «Назначенные» нет, остался «Отправленные»
  assert.deepEqual(tasksBy('assigned').map((t) => t.id), []);
  assert.deepEqual(tasksBy('sent').map((t) => t.id), ['pie']);
});

test('новая отправка постоянного задания: «Записей: 0 из N», прежнее выполнение уходит из завершённых', () => {
  assert.ok(tasksBy('done').some((t) => t.id === 'secret'), 'до отправки «Если никто не узнает» завершено');
  logStep('task', 'secret', 'sent', { permanent: { limit: 2 } });
  assert.deepEqual(tasksBy('permanent').filter((t) => t.id !== 'evidence').map((t) => [t.id, t.description]), [['secret', 'Записей: 0 из 2'], ['smer', 'Записей: 2 из 10']]);
  assert.ok(!tasksBy('done').some((t) => t.id === 'secret'), 'теперь оно постоянное, а не завершённое');
});

test('записи клиента: счётчик растёт, при наборе лимита карточка уходит из «Постоянных», записи остаются', () => {
  logStep('task', 'secret', 'done', { record: 1 });
  assert.equal(tasksBy('permanent').find((t) => t.id === 'secret').description, 'Записей: 1 из 2');
  logStep('task', 'secret', 'done', { record: 2 });
  assert.ok(!tasksBy('permanent').some((t) => t.id === 'secret'), 'лимит набран');
  assert.deepEqual(tasksBy('done').filter((t) => /^secret/.test(t.id)).map((t) => t.id), ['secret-r2', 'secret-r1']);
  // Постоянное без лимита остаётся в «Постоянных» сколько бы записей ни было
  logStep('task', 'worry', 'sent', { permanent: {} });
  for (let n = 1; n <= 4; n++) logStep('task', 'worry', 'done', { record: n });
  assert.equal(tasksBy('permanent').find((t) => t.id === 'worry').description, 'Записей: 4');
});

test('история и события: запись называется записью и ведёт к своему результату', () => {
  const events = historyEvents(readClientData()).filter((e) => e.kind === 'task' && e.ref === 'smer');
  assert.deepEqual(events.map((e) => e.text), [
    'Вы отправили постоянное психологическое задание «Дневник СМЭР» (всего записей: 10)',
    'Максим добавил запись 1 в психологическое задание «Дневник СМЭР»',
    'Максим добавил запись 2 в психологическое задание «Дневник СМЭР»',
  ]);
  assert.deepEqual(events.map((e) => e.record), [undefined, 1, 2]);
  const app = appEvents(readClientData()).filter((e) => /СМЭР/.test(e.text));
  assert.deepEqual(app.map((e) => [e.text, e.href]), [
    ['Добавил запись 2 в задание «Дневник СМЭР»', '/chat/maxim/result/maxim-smer-r2'],
    ['Добавил запись 1 в задание «Дневник СМЭР»', '/chat/maxim/result/maxim-smer-r1'],
  ]);
});

test('сколько ждёт ответа: сегодня, день, дня, дней; будущая и неверная даты — сегодня', () => {
  const { waitingText } = lib;
  const at = (m, d) => new Date(2026, m - 1, d, 15, 30);
  assert.equal(waitingText('09.10.2026', at(10, 9)), 'Сегодня');
  assert.deepEqual(
    [[10, 10], [10, 13], [10, 14], [10, 30], [11, 2]].map(([m, d]) => waitingText('09.10.2026', at(m, d))),
    ['1 день', '4 дня', '5 дней', '21 день', '24 дня'],
  );
  assert.equal(waitingText('09.10.2026', at(10, 1)), 'Сегодня');
  assert.equal(waitingText('не дата', at(10, 20)), 'Сегодня');
});

test('карточки чата клиента: у отправленного есть дата и время, у постоянного — число записей, последняя и дата назначения', () => {
  const data = readClientData();
  const sent = itemsWithStatus(data, 'task').find((t) => t.id === 'pie');
  assert.equal(sent.fullDate, '09.10.2026');
  assert.equal(sent.time, '09:40');
  const smer = tasksBy('permanent').find((t) => t.id === 'smer');
  assert.deepEqual(smer.records, { count: 2, last: '07.10.2026', since: '05.10.2026' });
  const record = tasksBy('done').find((t) => t.id === 'smer-r2');
  assert.equal(record.fullDate, '07.10.2026');
});

test('итог результата в карточке: у одной шкалы — её балл и уровень, у многих — самые выраженные', () => {
  const { resultGlance, findClientResult, scoreText } = lib;
  const glance = (id) => resultGlance(findClientResult(`maxim-${id}`).data);
  const phq = glance('phq9');
  assert.ok(phq.single);
  assert.deepEqual([phq.rows[0].score, phq.rows[0].max, phq.rows[0].tone, phq.rows[0].legend], [8, 27, 'yellow', 'Легкая']);
  assert.equal(phq.rows[0].chip, 'Лёгкие проявления');
  assert.ok(phq.rows[0].marks.every((m) => m > 0 && m < 1));
  assert.deepEqual([glance('gad7').rows[0].tone, glance('rses').rows[0].tone], ['orange', 'green']);
  // SCL-90: сначала красные основные (по доле от максимума), затем красные дополнительные
  const scl = glance('scl90');
  assert.ok(!scl.single);
  assert.deepEqual(scl.rows.map((r) => r.code), ['PST', 'GSI', 'МС']);
  assert.equal(scl.more, 9);
  // 5PFQ: в итог идут только шкалы с диапазонами, дополнительные без диапазонов не берутся
  const pfq = glance('5pfq');
  assert.deepEqual(pfq.rows.map((r) => r.tone), ['red', 'red', 'red']);
  assert.equal(pfq.more, 2);
  assert.equal(scoreText(1.28), '1,28');
  assert.equal(scoreText(66), '66');
});

test('снять постоянное и удалить: задание уходит в «Отправленные», удаление убирает карточку, у записи — только её', () => {
  const { cancelPermanent, deleteItems } = lib;
  assert.ok(tasksBy('permanent').some((t) => t.id === 'smer'));
  cancelPermanent(['smer', 'evidence']);
  assert.ok(!tasksBy('permanent').some((t) => t.id === 'smer' || t.id === 'evidence'));
  assert.ok(tasksBy('sent').some((t) => t.id === 'smer') && tasksBy('sent').some((t) => t.id === 'evidence'));
  // Записи остаются завершёнными
  assert.ok(tasksBy('done').some((t) => t.id === 'smer-r1'));
  deleteItems('task', ['evidence', 'smer-r1']);
  assert.ok(!tasksBy('sent').some((t) => t.id === 'evidence'));
  assert.ok(!tasksBy('done').some((t) => t.id === 'smer-r1') && tasksBy('done').some((t) => t.id === 'smer-r2'));
  deleteItems('test', ['itt']);
  assert.ok(!itemsWithStatus(readClientData(), 'test').some((t) => t.id === 'itt'));
});

test('журнал закрывается по сроку, лимиту или вручную, а записи привязаны к назначению', () => {
  const { assignmentEnd, assignmentMessages, journalStatus } = lib;
  const createdAt = new Date(2026, 10, 3, 14, 30).getTime();
  const first = { id: 'first', createdAt, taskOptions: { permanent: { limit: 2, days: 7 } } };
  const end = assignmentEnd(first);
  assert.equal(end.getTime(), new Date(2026, 10, 10, 14, 30).getTime());
  assert.equal(journalStatus(first, 1, end.getTime() - 1), '');
  assert.equal(journalStatus(first, 1, end.getTime()), 'Срок ведения истёк');
  assert.equal(journalStatus(first, 2, createdAt), 'Лимит записей достигнут');
  assert.equal(journalStatus({ ...first, assignmentClosed: true }, 0, createdAt), 'Приём записей завершён');
  assert.deepEqual(assignmentMessages([{ messages: [
    { id: 'r1', assignment: 'first', record: 1 }, { id: 'r2', assignment: 'second', record: 1 },
  ] }], 'first').map(({ id }) => id), ['r1']);
});

test('периодические дневники сохраняют один случай на запись, прежний бланк остаётся многозаписным', () => {
  const { TASKS, JOURNAL_FORM } = lib;
  for (const id of ['smer', 'worry', 'activation']) {
    const data = TASKS[id];
    const fields = (form) => data.blank.sections(form).flatMap(({ fields }) => fields).filter(({ kind }) => kind === 'entries');
    assert.deepEqual(fields(JOURNAL_FORM).map(({ count, max }) => [count, max]), [[1, 1]], id);
    assert.ok(fields('3').every(({ count, max }) => count === 3 && max > 3), id);
  }
});

test('в заключениях есть описания шкал и тексты для каждого заданного диапазона', () => {
  for (const id of ['smol', 'bdi', 'bhs', 'itt', 'ocr', 'gad7', 'rses', 'phq9', 'sq', 'ito', 'scl90', '5pfq']) {
    const data = lib.conclusionFor(id);
    for (const scale of data.scales) {
      const key = id + '/' + scale.code;
      assert.ok(scale.about.trim(), key);
      if (!scale.leveled) {
        assert.deepEqual(Object.keys(data.interpretation[scale.code] ?? {}), [], key);
        continue;
      }
      const profile = scale.group === 'extra' && data.extra ? { ...data, ...data.extra } : data;
      const leads = new Set();
      for (const { key: band } of lib.levelsOf(profile, scale)) {
        const paragraphs = data.interpretation[scale.code]?.[band];
        assert.ok(paragraphs?.length >= 2 && paragraphs.every(text => text.trim()), key + '/' + band);
        assert.ok(!leads.has(paragraphs[0]), key + '/' + band);
        leads.add(paragraphs[0]);
      }
    }
  }
});

test('предупреждение в PHQ-9 и SCL-90 зависит от отдельного ответа даже при минимальной сумме', () => {
  for (const [id, length, item, max] of [['phq9', 9, 9, 3], ['scl90', 90, 15, 4]]) {
    const answers = Array(length).fill(0);
    for (let value = 0; value <= max; value++) {
      answers[item - 1] = value;
      const result = lib.conclusionFromAnswers(id, answers, 'Единая', lib.conclusionFor(id).info);
      assert.equal(Boolean(result.alert), value > 0, id + '/' + value);
    }
  }
});

test('план дел: напоминания по времени каждой записи, без текста ответов в календаре', () => {
  const values = lib.emptyValues();
  const dates = ['2027-01-02T09:30', 'Во вторник после обеда', '', '2027-01-03T17:00'];
  values.entries.activities = dates.map(when => lib.fullValues({ text: { when, what: 'Личные данные' } }));
  const first = new Date(2027, 0, 2, 9, 30).getTime();
  assert.deepEqual(lib.activityTimes(values), [first, new Date(2027, 0, 3, 17).getTime()]);
  assert.equal(lib.REMINDER_LEAD, 600000);
  const event = lib.activityCalendar(first);
  assert.match(event, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT10M/);
  assert.ok(event.includes('DTSTART:' + new Date(first).toISOString().replace(/[-:]|\.\d{3}/g, '')));
  assert.doesNotMatch(event, /Личные данные/);
  const [plan] = lib.TASKS.activation.blank.sections('journal');
  const groups = plan.fields[0].groups;
  assert.equal(groups[1].fields[0].schedule, true);
  assert.deepEqual(groups.filter(group => group.afterSchedule).map(group => group.fields[0].id), ['moodAfter', 'pleasure', 'importance']);
});

test('прежние варианты сохраняют все поля после разделения блоков и пользовательские правки', () => {
  for (const [baseId, id, fields] of [
    ['activation', 'plan', ['what', 'when', 'moodBefore', 'moodAfter', 'pleasure', 'importance']],
    ['worry', 'worries', ['worry', 'before', 'kind', 'step', 'after']],
  ]) {
    const base = lib.TASKS[baseId];
    const draft = lib.currentTaskDraft({ baseId, blocks: [{ id, kind: 'original', groups: [
      { title: 'Мой заголовок', edited: { title: true } }, { title: 'Вторая часть' },
    ] }] }, base);
    assert.deepEqual(lib.currentTaskDraft(draft, base), draft);
    const section = base.blank.sections('1').find(item => item.id === id);
    const [field] = lib.variantSection(draft.blocks[0], base.blank.state, section).fields;
    assert.equal(field.groups[0].title, 'Мой заголовок');
    assert.deepEqual(lib.entryFields(field).map(item => item.id), fields);
  }
  const sentences = lib.TASKS.should.blank.sections('Женская').flatMap(section => section.fields);
  assert.equal(sentences.length, 10);
  assert.deepEqual(sentences.filter(field => field.fixed).map(field => field.id), ['s1', 's2', 's3']);
  assert.equal(sentences[0].starters[0], 'Я должна…');
});
