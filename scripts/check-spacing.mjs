// Проверка сетки для всех .css в src:
//   1. В margin, padding, gap и смещениях (top, right, bottom, left, inset) нельзя писать «голые» пиксели: только токены
//      (var(--space-*), var(--size-*), токены раскладки из styles/layout.css).
//   2. Основные размеры кратны 8, интерлиньяж и скругления кратны 4. Линии в 1 и 0,5 px и «пилюля» 999 px не в счёт.
// Осознанное исключение (линия, оптическая поправка, часть значка) пишут в той же строке комментарием с пояснением: /* grid:ok — причина */.
// Без пояснения проверка падает: списка прежних нарушений больше нет, он обнулён.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src';
const SPACING = /(?<![\w-])((?:scroll-)?(?:margin|padding)|gap|row-gap|column-gap|top|right|bottom|left|inset)(-top|-right|-bottom|-left|-inline|-block)?(-start|-end)?\s*:\s*([^;}]+)(;|(?=}))[ \t]*(\/\*[^]*?\*\/)?/g;
const SIZING = /(?<![\w-])((?:min-|max-)?(?:width|height|inline-size|block-size)|flex-basis|--size-[\w-]+|(?:--)?line-height(?:-[\w-]+)?|border-radius|border-top-left-radius|border-top-right-radius|border-bottom-left-radius|border-bottom-right-radius)\s*:\s*([^;}]+)(;|(?=}))[ \t]*(\/\*[^]*?\*\/)?/g;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (path.endsWith('.css')) files.push(path);
  }
})(ROOT);

const PX = /(?<![\w.-])(-?\d+(?:\.\d+)?)px/g;
// Для проверки размеров рассматриваем основное значение.
const withoutFallbacks = (value) => value.replace(/var\(\s*--[\w-]+\s*,[^()]*\)/g, 'var()');
const bad = [];
for (const file of files.sort()) {
  const css = readFileSync(file, 'utf8');
  // Комментарии, кроме того, что стоит сразу после объявления, для разбора не нужны: заменяем их пробелами той же длины (номера строк не плывут)
  const blank = (c) => c.replace(/[^\n]/g, ' ');
  const keepMarks = css
    .replace(/\/\*[^]*?\*\//g, (c) => (/grid:ok/.test(c) ? c : blank(c)))
    // Условия медиазапроса (max-width: 359px) — не размеры элемента
    .replace(/@(media|container|supports)[^{]*\{/g, blank);
  const lineOf = (index) => keepMarks.slice(0, index).split('\n').length;

  for (const m of keepMarks.matchAll(SPACING)) {
    if (m[6] && /grid:ok/.test(m[6])) continue;
    for (const px of m[4].matchAll(PX)) {
      if (Number(px[1]) === 0) continue;
      bad.push(`${file}:${lineOf(m.index)}  ${m[1]}${m[2] ?? ''}${m[3] ?? ''}: ${m[4].trim()}   (отступ в пикселях: нужен токен)`);
      break;
    }
  }
  for (const m of keepMarks.matchAll(SIZING)) {
    if (m[4] && /grid:ok/.test(m[4])) continue;
    const step = /radius|line-height/.test(m[1]) ? 4 : 8;
    const value = withoutFallbacks(m[2]).trim();
    // Отдельно проверяем прямую ссылку на шаг. Формулы с системными
    // отступами и размеры, зависящие от текста, проверяются в браузере.
    const spacing = value.match(/^var\(--space-(\d+)\)$/);
    if (spacing && (Number(spacing[1]) * 4) % step !== 0) {
      bad.push(`${file}:${lineOf(m.index)}  ${m[1]}: ${value}   (шаг ${step} px)`);
    }
    for (const px of value.matchAll(PX)) {
      const v = Number(px[1]);
      if (v === 0 || v === 1 || v === 0.5 || (v === 999 && m[1].includes('radius')) || v % step === 0) continue;
      bad.push(`${file}:${lineOf(m.index)}  ${m[1]}: ${m[2].trim()}   (размер вне сетки ${step})`);
      break;
    }
  }

}

if (bad.length) {
  console.error('Сетка 8/4 нарушена. Вместо пикселей берите токены (var(--space-*), --card-pad, --block-gap, --page-gutter).');
  console.error('Размеры кратны 8, высоты строк и скругления кратны 4. Осознанное исключение: /* grid:ok — причина */ в той же строке.');
  for (const line of bad) console.error('  ' + line);
  console.error(`Нарушений: ${bad.length}`);
  process.exit(1);
}
console.log(`Сетка 8/4 соблюдена: ${files.length} файлов, нарушений нет.`);
