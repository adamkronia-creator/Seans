// Проверка подсказок к настройкам теста и задания («?» у «Слепого тестирования», «Сохранить заполненный бланк», «Комментарий клиента», «Оценить состояние»): npm run test:help
// Данные не зависят от React, поэтому собираются esbuild и запускаются в Node как есть. Сами макеты собираются в приложении из выбранного теста (HelpScenes.tsx).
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
    contents: `export * from './src/data/optionHelp'; export * from './src/data/resultMode';`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  // Картинки подставляются именем файла: так видно, какой файл к какому слайду привязан
  loader: { '.webp': 'file', '.png': 'file', '.svg': 'file', '.jpg': 'file' },
  assetNames: '[name]',
  outdir: path.join(os.tmpdir(), 'seans-help-out'),
  logLevel: 'error',
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seans-help-'));
const file = path.join(dir, 'bundle.mjs');
fs.writeFileSync(file, built.outputFiles.find((f) => f.path.endsWith('.js')).text);
const { OPTION_HELP, HELP_SHOT, RESULT_MODES, completionOptions, needsCompletionText } = await import(pathToFileURL(file).href);
fs.rmSync(dir, { recursive: true, force: true });

const topics = Object.entries(OPTION_HELP);

const SCENES = ['blind-off', 'blind-on', 'shuffle', 'blind-chat', 'form', 'blank-off', 'blank-on', 'blank-view', 'result-thanks', 'result-score', 'result-full', 'result-custom', 'task-off', 'comment-on', 'comment-result', 'state-on', 'state-result'];
// Макет задания «до включения» один на «Комментарий клиента» и «Оценить состояние»: у обеих подсказок первый кадр — задание без этой настройки
const SHARED = ['task-off'];
const BLOCK_SCENES = {
  features: ['blind-on', 'shuffle', 'form'],
  testConclusion: ['blank-on', 'result-full'],
  taskFeatures: ['comment-on', 'state-on'],
};

test('в подсказках к блокам есть макет для каждого пункта', () => {
  assert.deepEqual(Object.keys(OPTION_HELP).sort(), ['blank', 'blind', 'comment', 'features', 'result', 'state', 'taskFeatures', 'testConclusion']);
  for (const [id, help] of topics) {
    assert.ok(help.title.length > 0, `${id}: нет названия окна`);
    if (BLOCK_SCENES[id]) assert.deepEqual(help.slides.map((slide) => slide.scene), BLOCK_SCENES[id]);
    else if (id === 'result') assert.deepEqual(help.slides.map(s => s.scene), RESULT_MODES.map(m => 'result-' + m.id));
    else assert.equal(help.slides.length, 3, `${id}: неверное число слайдов`);
    for (const slide of help.slides) {
      assert.ok(slide.alt.length > 10, `${id}: у слайда нет описания для экранных читалок`);
      assert.ok(slide.title.length > 0 && slide.title.length <= 28, `${id}: заголовок «${slide.title}» пустой или длиннее 28 знаков`);
      assert.ok(slide.text.length > 0 && slide.text.length <= 200, `${id}: подпись «${slide.title}» пустая или длиннее 200 знаков`);
    }
  }
});

test('макеты известны и не повторяются; размер кадра 393×480', () => {
  const seen = new Set();
  for (const [id, help] of topics) {
    // Подсказка к блоку может использовать макеты подсказок к отдельным пунктам.
    const own = new Set();
    for (const slide of help.slides) {
      if (BLOCK_SCENES[id]) {
        assert.ok(SCENES.includes(slide.scene), `${id}: неизвестный макет ${slide.scene}`);
        assert.ok(!own.has(slide.scene), `${id}: макет ${slide.scene} повторяется`);
        own.add(slide.scene);
        continue;
      }
      assert.ok(SCENES.includes(slide.scene), `${id}: неизвестный макет ${slide.scene}`);
      assert.ok(SHARED.includes(slide.scene) || !seen.has(slide.scene), `${id}: макет ${slide.scene} повторяется`);
      seen.add(slide.scene);
    }
  }
  assert.deepEqual(HELP_SHOT, { width: 393, height: 480 });
});

test('сообщение после теста передаётся только для режима «Свой текст»', () => {
  const draft = { result: 'custom', completionText: '  Спасибо!\nДо встречи.  ' };
  assert.equal(needsCompletionText({ result: 'custom', completionText: '   ' }), true);
  assert.equal(needsCompletionText(draft), false);
  assert.deepEqual(completionOptions(draft), { result: 'custom', completionText: 'Спасибо!\nДо встречи.' });
  for (const result of ['thanks', 'full', 'score']) {
    assert.equal(needsCompletionText({ result }), false);
    assert.deepEqual(completionOptions({ ...draft, result }), { result });
  }
});
