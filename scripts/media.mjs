import { readdir, readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import sharp from 'sharp';

// Единственные исходники — поставляемые с приложением фотографии и рисунки.
// Никакие пользовательские файлы в сборку не попадают.
export function media() {
  const variants = new Map();
  return {
    name: 'seans-media',
    enforce: 'pre',
    async buildStart() {
      const imports = await Promise.all(['chats','clientStore'].map(name => readFile('src/data/' + name + '.ts', 'utf8')));
      const names = new Set(imports.flatMap(code => [...code.matchAll(/assets\/avatars\/([\w-]+)\.jpg/g)].map(m => m[1])));
      for (const name of names) {
        const input = sharp('src/assets/avatars/' + name + '.jpg');
        variants.set('media/avatars/' + name + '.webp', await input.rotate().webp({ quality: 91 }).toBuffer());
      }
      const dir = 'public/packs/clovlets/';
      for (const file of await readdir(dir)) {
        if (!file.endsWith('.webp')) continue;
        const image = sharp(dir + file);
        await Promise.all([64,96,128,256].map(async width => {
          const result = await image.clone().resize(width).webp({ quality: 92, alphaQuality: 100 }).toBuffer();
          variants.set('media/clovlets/' + width + '/' + file, result);
        }));
      }
    },
    load(id) {
      if (!id.includes('/assets/avatars/') || !id.endsWith('.jpg')) return;
      const path = 'media/avatars/' + basename(id, '.jpg') + '.webp';
      if (variants.has(path)) return 'export default ' + JSON.stringify('./' + path);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const image = variants.get(req.url?.slice(1).split('?')[0]);
        if (!image) return next();
        res.setHeader('Content-Type', 'image/webp');
        res.end(image);
      });
    },
    generateBundle() {
      for (const [fileName, source] of variants) this.emitFile({ type:'asset', fileName, source });
    },
  };
}
