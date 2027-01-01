import { flushSync } from 'react-dom';

/*
 * Переходы между экранами на View Transitions API: браузер снимает экран до и после смены состояния
 * и сам проигрывает анимацию между снимками (стили — в styles/motion.css).
 *   forward — новый экран выезжает справа поверх прежнего (открыли чат, тест, результат);
 *   back    — текущий экран уезжает вправо, под ним возвращается предыдущий;
 *   fade    — мягкая смена содержимого (вкладки нижней панели); разделы чата листает SwipePager, а не переход;
 *   slide-next / slide-prev — соседний раздел нижней панели по свайпу: оба экрана едут вместе влево / вправо;
 *   contact-open / contact-close — общее фото в чате и карточке собеседника;
 *   none    — без анимации.
 * Где API нет (старые браузеры), новый экран просто въезжает или проявляется сам, без прежнего под ним.
 * При включённом у человека «уменьшении движения» экраны меняются сразу.
 */
export type TransitionKind = 'forward' | 'back' | 'fade' | 'none' | 'slide-next' | 'slide-prev' | 'contact-open' | 'contact-close' | 'collapse';

/** Событие на window: анимация перехода закончилась и на экране снова настоящие блоки, а не снимки */
const TRANSITION_END = 'app:transition-end';

interface ViewTransitionLike {
  finished: Promise<unknown>;
}
type StartViewTransition = (update: () => void | Promise<void>) => ViewTransitionLike;

const root = document.documentElement;
/** Идёт смена состояния внутри перехода: вложенные переходы не нужны, всё попадёт в тот же снимок */
let inside = false;
let serial = 0;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Кадры въезда для браузеров без View Transitions: только новый экран, старого под ним уже нет */
const ENTER: Partial<Record<TransitionKind, Keyframe[]>> = {
  forward: [{ transform: 'translateX(28px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
  back: [{ transform: 'translateX(-28px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
  'slide-next': [{ transform: 'translateX(100%)' }, { transform: 'none' }],
  'slide-prev': [{ transform: 'translateX(-100%)' }, { transform: 'none' }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
  'contact-open': [{ translate: '0 12px', opacity: 0 }, { translate: 'none', opacity: 1 }],
  collapse: [{ opacity: 0, scale: .98 }, { opacity: 1, scale: 1 }],
  'contact-close': [{ opacity: 0 }, { opacity: 1 }],
};

// При первом переходе React.lazy сначала рисует запасной экран. Дадим
// модулю время на загрузку, но не заморозим управление на медленной сети.
function waitForScreen() {
  const loading = document.querySelector('.screen[data-layer="top"] .screen-loading');
  if (!loading) return;
  return new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      if (!loading.isConnected || loading.closest('[data-layer="under"]')) finish();
    });
    function finish() {
      observer.disconnect();
      window.clearTimeout(timer);
      resolve();
    }
    const timer = window.setTimeout(finish, 450);
    observer.observe(document.getElementById('root')!, { childList: true, subtree: true });
  });
}

/**
 * Выполнить смену состояния (setState, переход по адресу) с анимацией экрана.
 * Смена идёт одним синхронным обновлением, поэтому в снимок «после» попадает уже готовый экран.
 */
export function transition(update: () => void, kind: TransitionKind = 'fade', origin?: HTMLElement): void {
  if (inside || kind === 'none' || reducedMotion()) {
    update();
    return;
  }

  const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition;
  if (!start) {
    inside = true;
    try {
      flushSync(update);
    } finally {
      inside = false;
    }
    const app = document.querySelector('.screen[data-layer="top"] .app__content') ?? document.querySelector('.app');
    const animation = app?.animate(ENTER[kind] ?? [], {
      duration: kind === 'fade' ? 180 : 260, easing: 'cubic-bezier(.25,.8,.25,1)',
    });
    animation?.addEventListener('finish', () => window.dispatchEvent(new Event(TRANSITION_END)), { once: true });
    return;
  }

  // Направление читают стили: html[data-transition='forward'] ...; имя снимка `app` тоже появляется только на время перехода
  const id = ++serial;
  const source = origin?.isConnected ? origin : undefined;
  root.removeAttribute('data-expand-ready');
  document.querySelector('[data-expand-source]')?.removeAttribute('data-expand-source');
  source?.setAttribute('data-expand-source', '');
  root.dataset.transition = source && kind === 'forward' ? 'expand' : kind;
  const run = start.call(document, () => {
    inside = true;
    try {
      flushSync(update);
      if (source && id === serial) root.setAttribute('data-expand-ready', '');
      return waitForScreen();
    } finally {
      inside = false;
    }
  });
  // Если переход прервал следующий, метку снимает уже он
  void run.finished
    .catch(() => undefined)
    .finally(() => {
      if (id === serial) {
        delete root.dataset.transition;
        root.removeAttribute('data-expand-ready');
        source?.removeAttribute('data-expand-source');
      }
      // Пока шёл переход, на месте экрана были его снимки: тем, кто ищет блоки под пальцем (полоса прокрутки), пора поискать снова
      window.dispatchEvent(new Event(TRANSITION_END));
    });
}
