import { offline } from './scripts/offline.mjs';
import { media } from './scripts/media.mjs';
import { defineConfig, type Plugin } from 'vite';
import systemIndex from './src/features/emoji/systemIndex';

function searchIndex(): Plugin {
  return {
    name: 'emoji-index',
    apply: 'build',
    load(id) {
      if (id.endsWith('/features/emoji/systemIndex.ts')) return 'export default ' + JSON.stringify(systemIndex);
    },
  };
}
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

// Цвета иконок из Figma заменяются на currentColor,
// чтобы цвет задавался через CSS (активная/неактивная вкладка и т.д.)
const ICON_COLORS = ['#A0A9B3', '#818C99', '#0088FF', '#1E1E1E'];

export default defineConfig({
  // Относительные пути, чтобы сайт работал по адресу github.io/<репозиторий>/
  base: './',
  worker: { plugins: () => [searchIndex()] },
  plugins: [
    searchIndex(),
    media(),
    offline(),
    react(),
    svgr({
      svgrOptions: {
        replaceAttrValues: Object.fromEntries(
          ICON_COLORS.map((c) => [c, 'currentColor']),
        ),
        svgProps: { width: '1em', height: '1em' },
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // React отдельным файлом: он почти не меняется, и при обновлении приложения браузер берёт его из кэша
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor';
          if (id.includes('/assets/icons/') && id.endsWith('?react')) return 'icons';
        },
      },
    },
  },
});
