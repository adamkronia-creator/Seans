import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Только известные файлы этой сборки. Оболочка скачивается при установке,
// остальные ресурсы попадают в кэш при первом использовании.
export function offline() {
  return {
    name: 'seans-offline',
    apply: 'build',
    // Стили каркаса загружаются одновременно с boot.ts, до восстановления хранилища.
    transformIndexHtml(html, { bundle }) {
      const main = Object.values(bundle).find(item => item.type === 'chunk' && item.name === 'main');
      if (!main) return;
      return [
        ...[...main.viteMetadata.importedCss].map(file => ({ tag: 'link', attrs: { rel: 'stylesheet', href: './' + file } })),
        { tag: 'link', attrs: { rel: 'modulepreload', href: './' + main.fileName } },
      ];
    },
    async writeBundle({ dir }, bundle) {
      const revisions = {};
      for (const path of (await readdir(dir, { recursive: true })).sort()) {
        if (!/^(index\.html|manifest\.webmanifest|[\w-]+\.png|(?:assets|media|solar-bold|packs)\/[\w./-]+\.(?:js|css|woff2|wasm|lottie|webp|svg|jpg|png))$/.test(path)) continue;
        const data = await readFile(join(dir, path));
        revisions[path] = createHash('sha256').update(data).digest('hex').slice(0, 16);
      }
      const entry = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry && item.facadeModuleId?.endsWith('/index.html'));
      const shell = new Set(['index.html', 'icon-192.png', 'manifest.webmanifest']);
      function add(file) {
        if (shell.has(file)) return;
        shell.add(file);
        const item = bundle[file];
        if (item?.type !== 'chunk') return;
        item.imports.forEach(add);
        item.viteMetadata.importedCss.forEach(css => shell.add(css));
      }
      add(entry.fileName);
      entry.dynamicImports.forEach(add);
      const worker = await readFile('src/app/service-worker.js', 'utf8');
      await writeFile(join(dir, 'sw.js'), 'const manifest = ' + JSON.stringify({ revisions, shell: [...shell] }) + ';\n' + worker);
    },
  };
}
