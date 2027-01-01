import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
// Курсив: настоящий Inter Italic (синтез наклона выключен в global.css, без этой гарнитуры курсив выглядел прямым)
import '@fontsource-variable/inter/opsz-italic.css';
import './styles/tokens.css';
import { initPacks } from './data/emojiPacks';
import './styles/global.css';
import './components/ScreenHeader/ScreenHeader.css';
import './styles/motion.css';
// Имя фото нужно браузеру до первого снимка, пока карточка контакта ещё не загружена.
import './pages/ContactPage/ContactTransition.css';
import './styles/micro.css';
import './styles/press.css';
import './styles/settings-page.css';
import App from './App';
import './styles/theme.css';
import './styles/typography.css';
import './styles/pm-tokens.css';
import './styles/text-blocks.css';
import './styles/pm-chats.css';
import './styles/layout.css';
import './styles/sheet.css';
import './styles/white-theme.css';
import './styles/navigation.css';
import './styles/chips.css';
import './styles/startup.css';
import './styles/night-theme.css';
import './styles/reading-size.css';
import './styles/list-rows.css';
import { initSectionSettings } from './data/sectionSettings';
import { initAppearance, isWhiteBackground } from './utils/appearance';
import { installHoverTitles } from './utils/hoverTitles';
import { installInertiaScroll } from './utils/inertiaScroll';
import { installNoAutofill } from './utils/noAutofill';
import { installPressEffect } from './utils/pressEffect';

// Поведение как в приложениях на телефоне: нажатие с пружиной и прокрутка колесом с инерцией (полоса прокрутки — системная);
// на компьютере у кнопок со значком появляются подсказки при наведении
// Фон: вариант, размытие и цвет текста (utils/appearance.ts)
initAppearance();
initPacks();
initSectionSettings();
installPressEffect();
installInertiaScroll();
installHoverTitles();
installNoAutofill();

function mount() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Предзагрузка скачивает файлы, а FontFaceSet дожидается готовности глифов.
// Не задерживаем запуск при недоступном шрифте или медленной сети.
if (isWhiteBackground() && document.fonts) {
  const font = document.fonts.load('16px "Inter Variable"', 'Я0');
  const timeout = new Promise<void>(resolve => window.setTimeout(resolve, 350));
  void Promise.race([font, timeout]).then(mount, mount);
} else {
  mount();
}
