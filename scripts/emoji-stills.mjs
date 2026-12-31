import { readdirSync, readFileSync } from 'node:fs';

// Chromium при повторной загрузке SVG может потерять :target и снова
// запустить анимацию. Собираем неподвижные версии без копий в Git.
export function emojiStills() {
  const files = new Map();
  for (const pack of readdirSync('public/packs', { withFileTypes: true })) {
    if (!pack.isDirectory()) continue;
    const dir = 'packs/' + pack.name;
    for (const name of readdirSync('public/' + dir)) {
      if (!name.endsWith('.svg')) continue;
      const svg = readFileSync('public/' + dir + '/' + name, 'utf8');
      // В этих SVG блок style содержит ключевые кадры, а группы задают animation.
      const still = svg.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/animation:[^;"]+;?/g, '');
      files.set(dir + '/still/' + name, Buffer.from(still));
    }
  }
  return files;
}
