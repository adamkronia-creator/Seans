import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { transform } from 'esbuild';
import { fileURLToPath } from 'node:url';
const root = new URL('../../src/assets/', import.meta.url);
const svgs = {},
  images = {};
for (const key of [
  'add',
  'paperclip',
  'smile-circle',
  'microphone',
  'plane-bold',
  'magnifier',
  'close',
  'heart',
  'heart-bold',
  'settings',
  'check-read',
  'bell',
  'alt-arrow-right',
  'tabs/Linear/fire-square',
  'tabs/Linear/document-text',
  'tabs/Linear/user',
  'tabs/Linear/chat-round-dots',
]) {
  svgs[key.split('/').pop()] = (
    await readFile(new URL('icons/solar/' + key + '.svg', root), 'utf8')
  ).replaceAll('currentColor', '#000000');
}
for (const [key, path] of Object.entries({
  maxim: 'avatars/maxim.jpg',
  vera: 'avatars/vera.jpg',
  alisa: 'avatars/alisa.jpg',
  gad: 'tests/covers/gad7.webp',
  task: 'tasks/covers/activation.webp',
  bg: 'bg-default.webp',
})) {
  images[key] = (
    await sharp(fileURLToPath(new URL(path, root)))
      .resize({ width: ['maxim', 'vera', 'alisa'].includes(key) ? 160 : 880, withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer()
  ).toString('base64');
}
const tokens = JSON.parse(await readFile(new URL('tokens.json', import.meta.url), 'utf8'));
const program = await readFile(new URL('system.js', import.meta.url), 'utf8');
const source =
  'async function main(){const assets=' +
  JSON.stringify({ svgs, images, tokens }) +
  ';\n' +
  program +
  '\nreturn buildSystem(figma,assets)\n}\nmain().then(()=>figma.closePlugin("Библиотека Сеанса готова")).catch(e=>{console.error(e);figma.closePlugin(String(e))})';
const out = new URL('./dist/', import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(
  new URL('code.js', out),
  (await transform(source, { target: 'es2017', legalComments: 'none' })).code,
);
await writeFile(
  new URL('manifest.json', out),
  JSON.stringify(
    {
      name: 'Сеанс • Дизайн-система',
      id: '1630881068099735999',
      api: '1.0.0',
      main: 'code.js',
      editorType: ['figma'],
      documentAccess: 'dynamic-page',
      networkAccess: { allowedDomains: ['none'] },
    },
    null,
    2,
  ),
);
