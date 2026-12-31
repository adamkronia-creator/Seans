import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import { emojiStills } from './scripts/emoji-stills.mjs';

// Цвета иконок из Figma заменяются на currentColor,
// чтобы цвет задавался через CSS (активная/неактивная вкладка и т.д.)
const ICON_COLORS = ['#A0A9B3', '#818C99', '#0088FF', '#1E1E1E'];

export default defineConfig({
  // Относительные пути, чтобы сайт работал по адресу github.io/<репозиторий>/
  base: './',
  plugins: [
    react(),
    {
      name: 'emoji-stills',
      configureServer(server) {
        const files = emojiStills();
        server.middlewares.use((req, res, next) => {
          const image = files.get(req.url?.slice(1).split('?')[0]);
          if (!image) return next();
          res.setHeader('Content-Type', 'image/svg+xml');
          res.end(image);
        });
      },
      generateBundle() {
        for (const [fileName, source] of emojiStills()) {
          this.emitFile({ type: 'asset', fileName, source });
        }
      },
    },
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
        manualChunks: (id) => (/node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'vendor' : undefined),
      },
    },
  },
});
