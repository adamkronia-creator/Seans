import { reducedMotion } from '../../utils/swipe';

interface VirtualKeyboard extends EventTarget {
  overlaysContent: boolean;
  readonly boundingRect: DOMRectReadOnly;
}

// Клавиатура и эмодзи делят одну область под редактором. В момент
// переключения прежняя панель остаётся видимой, пока её не закроет новая.
export function watchComposerViewport(field: HTMLElement, wrap: HTMLElement, chat: HTMLElement, onHidden: () => void) {
  const viewport = window.visualViewport;
  const touch = matchMedia('(pointer: coarse)').matches;
  const keyboard = window.top === window && touch
    ? (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard
    : undefined;
  const root = document.documentElement;
  const picker = wrap.querySelector<HTMLElement>('.composer-picker')!;
  let width = root.clientWidth;
  let fullHeight = root.clientHeight;
  let total = 0;
  let inset = 0;
  let restore = false;
  let open = false;
  let reserved = 0;
  let waiting = 0;
  let lastChange = -Infinity;
  let motion: Animation | undefined;
  let keyboardMotion = false;

  const panelHeight = () => {
    const value = parseFloat(getComputedStyle(wrap).getPropertyValue('--panel-height'));
    return Number.isFinite(value) ? value : picker.offsetHeight;
  };

  const frames = (from: number, to: number) => [
    { '--panel-height': `${from}px` }, { '--panel-height': `${to}px` },
  ];

  const settle = () => {
    if (open || reserved) return;
    wrap.style.removeProperty('--picker-top');
    onHidden();
  };

  // Меняем одну высоту: редактор и лента движутся вместе, а у читателя
  // старых сообщений положение текста сохраняется. Повторный тап начинает
  // движение с текущей высоты, а не с конца предыдущего перехода.
  const move = (from: number, animate: boolean, forKeyboard = false) => {
    motion?.cancel();
    motion = undefined;
    keyboardMotion = false;
    // Читаем целевую высоту до перерасчёта ленты: измерение offsetHeight
    // в этот момент уже сбросило бы scrollTop до новой нижней границы.
    const to = panelHeight();
    if (!animate || Math.abs(to - from) < 2 || reducedMotion()) {
      settle();
      return;
    }
    // У VirtualKeyboard API нет длительности системной анимации.
    // Мягкий разгон нужен лишь когда не было промежуточных кадров.
    const animation = wrap.animate(frames(from, to), forKeyboard
      ? { duration: 250, easing: 'cubic-bezier(.2,0,0,1)' }
      : { duration: 230, easing: 'cubic-bezier(.25,.8,.25,1)' });
    keyboardMotion = forKeyboard;
    motion = animation;
    animation.onfinish = () => {
      if (motion !== animation) return;
      motion = undefined;
      keyboardMotion = false;
      settle();
    };
  };

  const clearWait = () => {
    window.clearTimeout(waiting);
    waiting = 0;
    reserved = 0;
    wrap.removeAttribute('data-await-keyboard');
  };

  const finishSwitch = (from = picker.offsetHeight) => {
    clearWait();
    move(from, true);
  };

  const fit = () => {
    const focused = document.activeElement === field;
    const height = root.clientHeight;
    const rotated = width !== root.clientWidth;
    if (rotated) {
      width = root.clientWidth;
      fullHeight = height;
      wrap.style.removeProperty('--picker-top');
      clearWait();
    }
    // При изменении высоты всей страницы сохраняем прежний размер
    // чата. Иначе при закрытии клавиатуры браузер за один кадр уменьшит
    // scrollTop, прежде чем начнёт двигаться панель ввода.
    if (!focused && !inset && !wrap.hasAttribute('data-keyboard')) fullHeight = height;
    const resized = Math.max(0, fullHeight - height);
    const rect = focused && keyboard?.overlaysContent ? keyboard.boundingRect : undefined;
    const covered = rect && rect.bottom >= height - 1 ? rect.height : 0;
    const hidden = Math.max(covered, height - (viewport?.height ?? height));
    const visible = (focused || inset > 0) && (!viewport || viewport.scale === 1) && hidden > 1;
    const top = visible ? Math.max(0, (viewport?.offsetTop ?? 0) + window.scrollY) : 0;
    chat.style.top = top ? `${top}px` : '';

    inset = visible ? Math.round(hidden) : 0;
    const previous = total;
    total = inset + resized;
    const changed = total !== previous;
    const from = panelHeight();
    chat.style.setProperty('--composer-viewport', resized ? `${fullHeight}px` : '');
    wrap.toggleAttribute('data-keyboard', total > 0);
    wrap.style.setProperty('--composer-keyboard', `${total}px`);

    // Chrome может сначала передать высоту узкой полосы, затем всей
    // клавиатуры и ещё раз уточнить её после появления подсказок.
    // Последовательность реальных шагов жеста не сглаживаем повторно.
    const now = performance.now();
    const jump = touch && !open && !reserved && !rotated && Math.min(previous, total) <= 48
      && Math.abs(total - previous) > 120 && now - lastChange > 120;
    if (changed && Math.max(previous, total) > 48) lastChange = now;
    if (reserved && total > 0) {
      if (total >= reserved) finishSwitch(from);
      else {
        // Более низкая клавиатура: ждём окончания движения, затем
        // убираем оставшуюся полоску эмодзи, не оставляя пустого места.
        window.clearTimeout(waiting);
        waiting = window.setTimeout(finishSwitch, 80);
      }
    } else if (changed || rotated) {
      // Уточнение конечной высоты не должно ни отменять подъём, ни
      // запускать его заново. Сохраняем текущую точку и время окончания.
      if (keyboardMotion && motion?.effect instanceof KeyframeEffect && !rotated &&
          !open && !reserved && Math.abs(total - previous) <= 64 && !reducedMotion()) {
        const progress = motion.effect.getComputedTiming().progress ?? 0;
        if (progress < 1) {
          const start = (from - progress * total) / (1 - progress);
          motion.effect.setKeyframes(frames(start, total));
          return;
        }
      }
      move(from, jump, true);
    }
  };

  const focus = () => {
    lastChange = -Infinity;
    if (keyboard && !keyboard.overlaysContent) {
      keyboard.overlaysContent = true;
      restore = true;
    }
    if (open && touch) {
      reserved = picker.offsetHeight;
      if (reserved) {
        wrap.style.setProperty('--picker-top', `${fullHeight - reserved}px`);
        wrap.setAttribute('data-await-keyboard', '');
        // Внешняя клавиатура может не вызвать ни одного события.
        waiting = window.setTimeout(finishSwitch, 500);
      }
    }
    fit();
  };
  const release = () => {
    clearWait();
    if (keyboard && restore) keyboard.overlaysContent = false;
    restore = false;
  };
  const blur = () => {
    const from = picker.offsetHeight;
    const pending = !!reserved;
    release();
    fit();
    if (pending) move(from, true);
  };

  const setPicker = (show: boolean) => {
    if (open === show) return;
    const from = picker.offsetHeight;
    open = show;
    if (show) {
      if (total > 100) wrap.style.setProperty('--picker-top', `${fullHeight - total}px`);
      clearWait();
    }
    wrap.toggleAttribute('data-picker', show);
    move(from, !reserved && !wrap.hasAttribute('data-keyboard'));
  };

  for (const target of [window, viewport]) {
    target?.addEventListener('resize', fit);
    target?.addEventListener('scroll', fit);
  }
  keyboard?.addEventListener('geometrychange', fit);
  field.addEventListener('focus', focus);
  field.addEventListener('blur', blur);
  if (document.activeElement === field) focus();

  const stop = () => {
    for (const target of [window, viewport]) {
      target?.removeEventListener('resize', fit);
      target?.removeEventListener('scroll', fit);
    }
    keyboard?.removeEventListener('geometrychange', fit);
    field.removeEventListener('focus', focus);
    field.removeEventListener('blur', blur);
    motion?.cancel();
    motion = undefined;
    release();
    chat.style.removeProperty('top');
    wrap.style.removeProperty('--composer-keyboard');
    wrap.style.removeProperty('--picker-top');
    wrap.removeAttribute('data-keyboard');
    chat.style.removeProperty('--composer-viewport');
    wrap.removeAttribute('data-picker');
  };
  return { setPicker, stop };
}
