interface VirtualKeyboard extends EventTarget {
  overlaysContent: boolean;
  readonly boundingRect: DOMRectReadOnly;
}

// На Android браузер может прокручивать страницу к курсору одновременно
// с движением клавиатуры. Если доступна геометрия клавиатуры, берём её
// напрямую и отключаем автосдвиг только на время фокуса в сообщении.
export function watchComposerViewport(field: HTMLElement, wrap: HTMLElement, chat: HTMLElement, sync: () => void) {
  const viewport = window.visualViewport;
  const keyboard = window.top === window && matchMedia('(pointer: coarse)').matches
    ? (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard
    : undefined;
  let restore = false;
  let inset = 0;
  let height = document.documentElement.clientHeight;

  const fit = () => {
    const focused = document.activeElement === field;
    const tracking = focused || inset > 0;
    const screenHeight = document.documentElement.clientHeight;
    const rect = focused && keyboard?.overlaysContent ? keyboard.boundingRect : undefined;
    // Плавающая клавиатура не занимает всю нижнюю часть экрана.
    const covered = rect && rect.bottom >= screenHeight - 1 ? rect.height : 0;
    const hidden = Math.max(covered, screenHeight - (viewport?.height ?? screenHeight));
    const visible = tracking && (!viewport || viewport.scale === 1) && hidden > 1;
    const top = visible ? Math.max(0, (viewport?.offsetTop ?? 0) + window.scrollY) : 0;
    chat.style.top = top ? `${top}px` : '';

    const next = visible ? Math.round(hidden) : 0;
    if (next === inset && height === screenHeight) return;
    inset = next;
    height = screenHeight;
    wrap.style.setProperty('--composer-keyboard', inset ? `${inset}px` : '');
    wrap.toggleAttribute('data-keyboard', visible);
    // В том же кадре фиксируем старую позицию и новый отступ ленты.
    sync();
  };

  const focus = () => {
    if (keyboard && !keyboard.overlaysContent) {
      keyboard.overlaysContent = true;
      restore = true;
    }
    fit();
  };
  const release = () => {
    if (keyboard && restore) keyboard.overlaysContent = false;
    restore = false;
  };
  const blur = () => {
    release();
    fit();
  };

  for (const target of [window, viewport]) {
    target?.addEventListener('resize', fit);
    target?.addEventListener('scroll', fit);
  }
  keyboard?.addEventListener('geometrychange', fit);
  field.addEventListener('focus', focus);
  field.addEventListener('blur', blur);
  if (document.activeElement === field) focus();

  return () => {
    for (const target of [window, viewport]) {
      target?.removeEventListener('resize', fit);
      target?.removeEventListener('scroll', fit);
    }
    keyboard?.removeEventListener('geometrychange', fit);
    field.removeEventListener('focus', focus);
    field.removeEventListener('blur', blur);
    release();
    chat.style.removeProperty('top');
    wrap.style.removeProperty('--composer-keyboard');
    wrap.removeAttribute('data-keyboard');
  };
}
