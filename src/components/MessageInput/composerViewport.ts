interface VirtualKeyboard extends EventTarget {
  overlaysContent: boolean;
  readonly boundingRect: DOMRectReadOnly;
}

// Берём положение клавиатуры у браузера. Собственная анимация отставала
// от её движения и запускалась заново при уточнении высоты на Android.
export function watchComposerViewport(field: HTMLElement, wrap: HTMLElement, chat: HTMLElement) {
  const viewport = window.visualViewport;
  const keyboard = window.top === window && matchMedia('(pointer: coarse)').matches
    ? (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard
    : undefined;
  const root = document.documentElement;
  let width = root.clientWidth;
  let fullHeight = root.clientHeight;
  let inset = 0;
  let restore = false;
  let waiting = 0;
  let reserved = 0;

  const stopWaiting = () => {
    window.clearTimeout(waiting);
    waiting = 0;
    reserved = 0;
    wrap.removeAttribute('data-await-keyboard');
  };

  const fit = () => {
    const focused = document.activeElement === field;
    const height = root.clientHeight;
    if (width !== root.clientWidth) {
      width = root.clientWidth;
      fullHeight = height;
      wrap.style.removeProperty('--picker-top');
      stopWaiting();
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

    inset = visible ? Math.round(hidden) : 0;
    wrap.style.setProperty('--composer-keyboard', inset ? `${inset}px` : '');
    wrap.toggleAttribute('data-keyboard', inset + resized > 0);
    if (waiting && inset + resized >= reserved) stopWaiting();
  };

  const focus = () => {
    if (keyboard && !keyboard.overlaysContent) {
      keyboard.overlaysContent = true;
      restore = true;
    }
    // При возврате из эмодзи фокус приходит раньше клавиатуры. Сохраняем
    // место до её появления. Таймер нужен для внешней клавиатуры.
    if (wrap.classList.contains('composer-wrap--panel') && matchMedia('(pointer: coarse)').matches) {
      const picker = wrap.querySelector<HTMLElement>('.composer-picker');
      reserved = (picker?.offsetHeight ?? 0) + Math.max(0, fullHeight - root.clientHeight);
      wrap.style.setProperty('--picker-top', `${fullHeight - reserved}px`);
      wrap.setAttribute('data-await-keyboard', '');
      waiting = window.setTimeout(() => {
        stopWaiting();
        fit();
      }, 400);
    }
    fit();
  };
  const release = () => {
    stopWaiting();
    if (keyboard && restore) keyboard.overlaysContent = false;
    restore = false;
  };
  const blur = () => {
    // Запоминаем границу, а не размер. Пока браузер возвращает высоту
    // странице, CSS отдаёт освободившееся место эмодзи в том же кадре.
    const edge = root.clientHeight - inset;
    if (fullHeight - edge > 100) wrap.style.setProperty('--picker-top', `${edge}px`);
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
    wrap.style.removeProperty('--picker-top');
    wrap.removeAttribute('data-keyboard');
  };
}
