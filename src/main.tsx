import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
// Курсив: настоящий Inter Italic (синтез наклона выключен в global.css, без этой гарнитуры курсив выглядел прямым)
import '@fontsource-variable/inter/opsz-italic.css';
import '@fontsource-variable/roboto';
import './styles/tokens.css';
import './styles/global.css';
import './styles/motion.css';
import './styles/micro.css';
import './styles/press.css';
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
import { initAppearance } from './utils/appearance';
import { installHoverTitles } from './utils/hoverTitles';
import { installInertiaScroll } from './utils/inertiaScroll';
import { installNoAutofill } from './utils/noAutofill';
import { installPressEffect } from './utils/pressEffect';

// Поведение как в приложениях на телефоне: нажатие с пружиной и прокрутка колесом с инерцией (полоса прокрутки — системная);
// на компьютере у кнопок со значком появляются подсказки при наведении
// Фон: вариант, размытие и цвет текста (utils/appearance.ts)
initAppearance();
installPressEffect();
installInertiaScroll();
installHoverTitles();
installNoAutofill();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
