import { reducedMotion } from '../../utils/swipe';

interface VirtualKeyboard extends EventTarget {
  overlaysContent: boolean;
  readonly boundingRect: DOMRectReadOnly;
}

type MotionKind = 'picker' | 'keyboard' | 'switch';

const stabilityDelay = 110;
const keyboardRiseTime = 250;
const keyboardThreshold = 100;
const partialKeyboard = (height: number, expected: number) => height < Math.min(expected * .65, 180);

// Клавиатура и эмодзи делят одну область под редактором. В момент
// переключения прежняя панель остаётся видимой, пока её не закроет новая.
export function watchComposerViewport(field: HTMLElement, wrap: HTMLElement, chat: HTMLElement,
  onHidden: () => void, onLayoutChange: () => void) {
  const viewport = window.visualViewport;
  const touch = matchMedia('(pointer: coarse)').matches;
  const keyboard = window.top === window && touch
    ? (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard
    : undefined;
  const root = document.documentElement;
  const picker = wrap.querySelector<HTMLElement>('.composer-picker')!;
  const composer = wrap.querySelector<HTMLElement>('.composer')!;
  let width = root.clientWidth;
  let fullHeight = root.clientHeight;
  let total = 0;
  let inset = 0;
  let restore = false;
  let open = false;
  let reserved = 0;
  let lastKeyboardHeight = 0;
  let waiting = 0;
  let afterSwitch: 'waiting' | 'stable' | undefined;
  let pendingSize: { height: number; timer: number } | undefined;
  let keyboardSince: number | undefined;
  let lastChange = -Infinity;
  let motion: Animation | undefined;
  let editorMotion: Animation | undefined;
  let motionKind: MotionKind | undefined;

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

  const cancelMotion = () => {
    editorMotion?.cancel();
    editorMotion = undefined;
    motion?.cancel();
    motion = undefined;
    motionKind = undefined;
  };

  // Округление до полных строк может убрать или добавить строку прямо
  // в середине перехода. Высоту длинного черновика меняем вместе с панелью.
  const editorHeight = () => {
    const style = getComputedStyle(composer);
    return Math.min(parseFloat(style.getPropertyValue('--composer-limit')),
      parseFloat(style.getPropertyValue('--composer-extra')));
  };

  const move = (from: number, animate: boolean, kind: MotionKind = 'picker', oldHeight = 0) => {
    cancelMotion();
    // Читаем целевую высоту до перерасчёта ленты: измерение offsetHeight
    // в этот момент уже сбросило бы scrollTop до новой нижней границы.
    const to = panelHeight();
    if (!animate || Math.abs(to - from) < 2 || reducedMotion()) {
      settle();
      return;
    }
    // У VirtualKeyboard API нет длительности системной анимации.
    // Мягкий разгон нужен лишь когда не было промежуточных кадров.
    const timing = kind === 'keyboard'
      ? { duration: 250, easing: 'cubic-bezier(.2,0,0,1)' }
      : { duration: kind === 'switch' ? 160 : 180, easing: 'cubic-bezier(.25,.8,.25,1)' };
    if (kind === 'switch' && oldHeight > 0) {
      const height = editorHeight();
      if (height > 0 && height !== oldHeight) {
        editorMotion = composer.animate([
          { '--composer-limit': `${oldHeight}px` }, { '--composer-limit': `${height}px` },
        ], timing);
      }
    }
    const animation = wrap.animate(frames(from, to), timing);
    motionKind = kind;
    motion = animation;
    // При снятии резерва клавиатуры браузер может ограничить scrollTop
    // конечной высотой ещё до первого кадра. Вернём последнюю реплику
    // на место до события scroll, если чат уже был прокручен до конца.
    if (kind === 'switch' && to < from) onLayoutChange();
    animation.onfinish = () => {
      if (motion !== animation) return;
      motion = undefined;
      editorMotion = undefined;
      motionKind = undefined;
      settle();
    };
  };

  const cancelCheck = () => {
    if (pendingSize) window.clearTimeout(pendingSize.timer);
    pendingSize = undefined;
  };

  const clearWait = () => {
    cancelCheck();
    afterSwitch = undefined;
    window.clearTimeout(waiting);
    waiting = 0;
    keyboardSince = undefined;
    reserved = 0;
    wrap.removeAttribute('data-await-keyboard');
    wrap.style.removeProperty('--reserved-height');
  };

  const finishSwitch = () => {
    if (!reserved) return;
    const from = reserved;
    const oldHeight = editorHeight();
    clearWait();
    // Даже когда ожидание панели истекло, клавиатура может открыться позже.
    // Защищаем первую полную высоту до следующего жеста или потери фокуса.
    afterSwitch = total > keyboardThreshold ? 'stable' : 'waiting';
    if (afterSwitch === 'stable') lastKeyboardHeight = total;
    move(from, true, 'switch', oldHeight);
  };

  // При первом открытии сразу освобождаем место под клавиатуру.
  // При повторном Chrome может на несколько кадров завысить размер.
  // Пока он уточняется, оставляем границу на последней известной высоте.
  const waitForKeyboard = (confirmed = false) => {
    window.clearTimeout(waiting);
    const now = performance.now();
    if (total > reserved) {
      keyboardSince ??= now;
      if (lastKeyboardHeight && !confirmed) {
        waiting = window.setTimeout(() => waitForKeyboard(true), stabilityDelay);
        return;
      }
      if (confirmed) lastKeyboardHeight = total;
      reserved = total;
      wrap.style.setProperty('--reserved-height', `${reserved}px`);
    }
    if (partialKeyboard(total, reserved)) {
      // Дополнительное время для медленного запуска нужно, только если
      // клавиатура уже открывалась или пришла полоса подсказок.
      keyboardSince = undefined;
      waiting = window.setTimeout(finishSwitch, lastKeyboardHeight || total ? 700 : 300);
      return;
    }
    // Запуск клавиатуры после касания может задержаться. Отсчитываем
    // время её подъёма с первой высоты и даём уточниться последнему кадру.
    keyboardSince ??= now;
    waiting = window.setTimeout(finishSwitch, Math.max(120, keyboardRiseTime - (now - keyboardSince)));
  };

  const prepareKeyboard = () => {
    if (open && touch && !reserved) {
      reserved = panelHeight();
      if (reserved > 0) {
        cancelMotion();
        wrap.style.setProperty('--reserved-height', `${reserved}px`);
        wrap.setAttribute('data-await-keyboard', '');
        waitForKeyboard();
      }
    }
    if (keyboard && !keyboard.overlaysContent) {
      keyboard.overlaysContent = true;
      restore = true;
    }
  };

  const fit = () => {
    const focused = document.activeElement === field;
    const height = root.clientHeight;
    const rotated = width !== root.clientWidth;
    if (rotated) {
      width = root.clientWidth;
      fullHeight = height;
      lastKeyboardHeight = 0;
      wrap.style.removeProperty('--picker-top');
      clearWait();
    }
    const rect = focused && keyboard?.overlaysContent ? keyboard.boundingRect : undefined;
    // При одновременных resize и geometrychange прямоугольник ещё
    // может быть в координатах полного окна. Учитываем только пересечение.
    const covered = rect && rect.bottom >= height - 1 ? Math.max(0, height - rect.top) : 0;
    const hidden = Math.max(covered, height - (viewport?.height ?? height));
    // Chrome обновляет сдвиг окна и его высоту в разных кадрах.
    // Даже при нулевой высоте клавиатуры окно ещё может быть сдвинуто.
    const trackViewport = (focused || open || inset > 0 || !!chat.style.top) && (!viewport || viewport.scale === 1);
    const top = trackViewport ? Math.max(0, (viewport?.offsetTop ?? 0) + window.scrollY) : 0;
    chat.style.top = top ? `${top}px` : '';

    const nextInset = trackViewport && hidden > 1 ? Math.round(hidden) : 0;
    // В WebView сама клавиатура может уменьшить страницу. Но если она
    // перекрывает уже новое окно, изменение его высоты (например, из-за
    // адресной строки Chrome) нельзя повторно прибавлять к клавиатуре.
    const overlay = rect?.height ? Math.abs(rect.bottom - height) <= 1 : nextInset > 0;
    // После blur сохраняем старую высоту только пока окно всё ещё
    // уменьшено на размер клавиатуры. Это важно при быстром возврате
    // в WebView, когда страница ещё не успела развернуться под эмодзи.
    const stillResized = total > 0 && fullHeight - height > keyboardThreshold;
    if (!touch || height > fullHeight || overlay || (!focused && !stillResized)) fullHeight = height;
    const resized = Math.max(0, fullHeight - height);
    const next = nextInset + resized;
    // Запоздалый кадр от прошлой клавиатуры может прийти и после конца
    // анимации. Проверяем одиночный скачок, пока высота после возврата
    // стабильна. Два разных шага подряд означают реальное движение.
    if (focused && afterSwitch === 'stable' && (partialKeyboard(next, total) || next > total)) {
      // Полоса подсказок может оставаться одна на всё время подъёма клавиатуры.
      // Нулевую высоту (закрытие) и второй шаг жеста обрабатываем как раньше.
      const suggestionsOnly = next > 0 && partialKeyboard(next, total);
      pendingSize ??= {
        height: next,
        timer: window.setTimeout(() => {
          afterSwitch = undefined;
          fit();
        }, suggestionsOnly ? keyboardRiseTime : stabilityDelay),
      };
      if (pendingSize.height === next) return;
    }
    cancelCheck();
    if (next !== total) {
      // После таймаута защищаем лишь возврат сразу к известной высоте.
      // Промежуточный размер начинает жест, его следующие кадры пропускаем без задержки.
      const restored = afterSwitch === 'waiting' && focused && next > keyboardThreshold
        && Math.abs(next - lastKeyboardHeight) <= 1;
      afterSwitch = restored ? 'stable' : undefined;
    }
    inset = nextInset;
    const previous = total;
    total = next;
    const changed = total !== previous;
    const from = panelHeight();
    const switching = changed && !rotated && motionKind === 'switch';
    const oldHeight = switching ? editorHeight() : 0;
    chat.style.setProperty('--composer-viewport', resized ? `${fullHeight}px` : '');
    wrap.toggleAttribute('data-keyboard', total > 0);
    wrap.style.setProperty('--composer-keyboard', `${total}px`);

    if (reserved) {
      if (changed) waitForKeyboard();
      return;
    }
    if (switching) {
      // Позднее уточнение размера продолжает движение с текущей позиции.
      if (total > keyboardThreshold) lastKeyboardHeight = total;
      move(from, total < from, 'switch', oldHeight);
      return;
    }

    // Chrome может сначала передать высоту узкой полосы, затем всей
    // клавиатуры и ещё раз уточнить её после появления подсказок.
    // Последовательность реальных шагов жеста не сглаживаем повторно.
    const now = performance.now();
    const jump = touch && !open && !rotated && Math.min(previous, total) <= 48
      && Math.abs(total - previous) > 120 && now - lastChange > 120;
    if (changed && Math.max(previous, total) > 48) lastChange = now;
    if (changed || rotated) {
      // Уточнение конечной высоты не должно ни отменять подъём, ни
      // запускать его заново. Сохраняем текущую точку и время окончания.
      if (motionKind === 'keyboard' && motion?.effect instanceof KeyframeEffect && !rotated &&
          !open && Math.abs(total - previous) <= 64 && !reducedMotion()) {
        const progress = motion.effect.getComputedTiming().progress ?? 0;
        if (progress < 1) {
          const start = (from - progress * total) / (1 - progress);
          motion.effect.setKeyframes(frames(start, total));
          return;
        }
      }
      move(from, jump, 'keyboard');
    }
  };

  const focus = () => {
    // Вставка эмодзи для истории отмены временно фокусирует редактор
    // с inputMode="none". Системная клавиатура в этом случае не нужна.
    if (field.inputMode === 'none') return;
    lastChange = -Infinity;
    prepareKeyboard();
    fit();
  };
  const release = () => {
    clearWait();
    if (keyboard && restore) keyboard.overlaysContent = false;
    restore = false;
  };
  const blur = () => {
    if (field.inputMode === 'none') return;
    const from = picker.offsetHeight;
    const pending = !!reserved;
    // Пока открыты эмодзи, сохраняем режим VirtualKeyboard. Переключение
    // overlaysContent на каждом blur само запускает resize и сдвиг страницы.
    if (!open) release();
    fit();
    if (pending) move(from, true);
  };

  const keydown = (event: KeyboardEvent) => {
    // На планшете с внешней клавиатурой размеры окна не поменяются.
    // Реальная клавиша позволяет сразу завершить ожидание, не трогая IME.
    if (reserved && !total && event.code && !event.isComposing && event.key !== 'Unidentified') finishSwitch();
  };

  const setPicker = (show: boolean) => {
    if (open === show) return;
    const from = picker.offsetHeight;
    open = show;
    if (show) {
      if (!reserved && total > keyboardThreshold) lastKeyboardHeight = total;
      // При быстром развороте reserved может быть промежуточным пиком.
      if (lastKeyboardHeight) wrap.style.setProperty('--picker-top', `${fullHeight - lastKeyboardHeight}px`);
      clearWait();
    } else if (document.activeElement !== field) {
      release();
    }
    wrap.toggleAttribute('data-picker', show);
    if (!reserved) move(from, !wrap.hasAttribute('data-keyboard'));
  };

  for (const target of [window, viewport]) {
    target?.addEventListener('resize', fit);
    target?.addEventListener('scroll', fit);
  }
  keyboard?.addEventListener('geometrychange', fit);
  field.addEventListener('focus', focus);
  field.addEventListener('blur', blur);
  field.addEventListener('keydown', keydown);
  if (document.activeElement === field) focus();

  const stop = () => {
    for (const target of [window, viewport]) {
      target?.removeEventListener('resize', fit);
      target?.removeEventListener('scroll', fit);
    }
    keyboard?.removeEventListener('geometrychange', fit);
    field.removeEventListener('focus', focus);
    field.removeEventListener('blur', blur);
    field.removeEventListener('keydown', keydown);
    cancelMotion();
    release();
    chat.style.removeProperty('top');
    wrap.style.removeProperty('--composer-keyboard');
    wrap.style.removeProperty('--picker-top');
    wrap.removeAttribute('data-keyboard');
    chat.style.removeProperty('--composer-viewport');
    wrap.removeAttribute('data-picker');
  };
  return { setPicker, prepareKeyboard, stop };
}
