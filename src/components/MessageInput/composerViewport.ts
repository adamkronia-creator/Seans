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
  let inset = 0;
  let restore = false;
  let open = false;
  let reserved = 0;
  let waiting = 0;
  let lastChange = -Infinity;
  let motion: Animation | undefined;

  const settle = () => {
    if (open || reserved) return;
    wrap.style.removeProperty('--picker-top');
    onHidden();
  };

  // Меняем одну высоту: редактор и лента движутся вместе, а у читателя
  // старых сообщений положение текста сохраняется. Повторный тап начинает
  // движение с текущей высоты, а не с конца предыдущего перехода.
  const move = (from: number, animate: boolean) => {
    motion?.cancel();
    motion = undefined;
    // Читаем целевую высоту до перерасчёта ленты: измерение offsetHeight
    // в этот момент уже сбросило бы scrollTop до новой нижней границы.
    const to = parseFloat(getComputedStyle(wrap).getPropertyValue('--panel-height'));
    if (!animate || !Number.isFinite(to) || Math.abs(to - from) < 2 || reducedMotion()) {
      settle();
      return;
    }
    const animation = wrap.animate([
      { '--panel-height': `${from}px` }, { '--panel-height': `${to}px` },
    ], { duration: 230, easing: 'cubic-bezier(.25,.8,.25,1)' });
    motion = animation;
    animation.onfinish = () => {
      if (motion !== animation) return;
      motion = undefined;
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
    // Одни браузеры уменьшают страницу целиком, другие — только видимую
    // область. Часть, уже вычтенную из страницы, повторно не добавляем.
    if (!focused && !inset && !wrap.hasAttribute('data-keyboard')) fullHeight = height;
    const resized = Math.max(0, fullHeight - height);
    const rect = focused && keyboard?.overlaysContent ? keyboard.boundingRect : undefined;
    const covered = rect && rect.bottom >= height - 1 ? rect.height : 0;
    const hidden = Math.max(covered, height - (viewport?.height ?? height));
    const visible = (focused || inset > 0) && (!viewport || viewport.scale === 1) && hidden > 1;
    const top = visible ? Math.max(0, (viewport?.offsetTop ?? 0) + window.scrollY) : 0;
    chat.style.top = top ? `${top}px` : '';

    const next = visible ? Math.round(hidden) : 0;
    const changed = next !== inset;
    const total = next + resized;
    const from = picker.offsetHeight;
    wrap.toggleAttribute('data-keyboard', total > 0);
    wrap.toggleAttribute('data-resized', resized > 0);
    wrap.style.setProperty('--composer-keyboard', `${next}px`);

    // За жестом клавиатуры следуем кадр в кадр. Если браузер сообщил
    // только конечную высоту, плавно проходим этот скачок один раз.
    const now = performance.now();
    const jump = !open && !reserved && !rotated && !resized && (!inset || !next)
      && Math.abs(next - inset) > 120 && now - lastChange > 120;
    if (changed) lastChange = now;
    inset = next;
    if (reserved && total > 0) {
      if (total >= reserved) finishSwitch(from);
      else {
        // Более низкая клавиатура: ждём окончания движения, затем
        // убираем оставшуюся полоску эмодзи, не оставляя пустого места.
        window.clearTimeout(waiting);
        waiting = window.setTimeout(finishSwitch, 80);
      }
    } else if (changed || rotated) {
      move(from, jump);
    }
  };

  const focus = () => {
    if (keyboard && !keyboard.overlaysContent) {
      keyboard.overlaysContent = true;
      restore = true;
    }
    if (open && touch) {
      reserved = picker.offsetHeight + Math.max(0, fullHeight - root.clientHeight);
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
      // Когда WebView возвращает высоту странице, место ниже
      // сохранённой границы сразу достаётся эмодзи.
      const edge = root.clientHeight - inset;
      if (fullHeight - edge > 100) wrap.style.setProperty('--picker-top', `${edge}px`);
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
    wrap.removeAttribute('data-resized');
    wrap.removeAttribute('data-picker');
  };
  return { setPicker, stop };
}
