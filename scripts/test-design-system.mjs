import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import postcss from 'postcss';
import ts from 'typescript';

const files = readdirSync('src', { recursive: true });
const read = file => readFileSync('src/' + file, 'utf8');

test('Элементы управления создаются в своих базовых компонентах', () => {
  const sources = {
    button: 'components/Controls/Button.tsx',
    range: 'components/Controls/Slider.tsx',
    radio: 'components/Controls/Radio.tsx',
    file: 'components/Controls/FileInput.tsx',
    switch: 'components/Switch/Switch.tsx',
  };
  const seen = new Set();
  for (const file of files.filter(f => f.endsWith('.tsx'))) {
    const tree = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText();
        const attr = name => node.attributes.properties.find(p => p.name?.text === name)?.initializer?.text;
        const kind = tag === 'button' ? tag : tag === 'input' ? attr('type') : attr('role') === 'switch' ? 'switch' : undefined;
        if (Object.hasOwn(sources, kind)) {
          assert.equal(file, sources[kind], file + ' — используй ' + sources[kind]);
          seen.add(kind);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  assert.deepEqual(seen, new Set(Object.keys(sources)));
});

test('Темы задают палитру, обои меняют только фоновый слой', () => {
  const wallpaper = new Set(['--scene', '--chat-surface', '--chat-pattern']);
  const modes = new Set();
  for (const file of files.filter(f => f.endsWith('.css'))) {
    const css = postcss.parse(read(file), { from: file });
    css.walkRules(rule => {
      if (!/\[data-(ink|bg)\b/.test(rule.selector)) return;
      assert.equal(file, 'styles/theme.css', rule.selector);
      const bg = rule.selector.includes('[data-bg');
      modes.add(bg ? 'bg' : 'ink');
      rule.walkDecls(({ prop }) => {
        if (bg) assert.ok(wallpaper.has(prop), prop);
        else {
          assert.ok(prop.startsWith('--') || prop === 'color-scheme', prop);
          assert.doesNotMatch(prop, /^--(?:space|size|radius|font|type|line-height|row-h|page-gutter)(?:-|$)/);
        }
      });
    });
  }
  assert.deepEqual(modes, new Set(['ink', 'bg']));
});
