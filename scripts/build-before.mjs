// Последний main до правок сетки, типографики, компонентов и декора.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'vite';

const revision = '2d51786f64b0e015c98ae03b5afbb1a5c2caee53';
const outDir = resolve('public/before');
if (existsSync(outDir + '/index.html') && readFileSync(outDir + '/index.html', 'utf8').includes(revision)) {
  process.exit(0);
}
const root = mkdtempSync(resolve(tmpdir(), 'seans-before-'));
try {
  const snapshot = execFileSync('git', ['archive', revision, 'index.html', 'src', 'public', 'tsconfig.json', 'vite.config.ts', 'package.json'],
    { maxBuffer: 128 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', root], { input: snapshot });
  symlinkSync(resolve('node_modules'), root + '/node_modules', 'junction');
  const html = root + '/index.html';
  writeFileSync(html, readFileSync(html, 'utf8').replace('<head>', `<head>
    <meta name="revision" content="${revision}">
    <script>
      if (window.frameElement?.hasAttribute('data-preview')) parent.preparePreview(window);
      else location.replace('../compare.html');
    </script>`));
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
} finally {
  rmSync(root, { recursive: true, force: true });
}
