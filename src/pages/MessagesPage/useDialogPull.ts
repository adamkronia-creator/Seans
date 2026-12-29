import { useLayoutEffect, useRef, type RefObject } from 'react';
import { elastic, flingScroll, reducedMotion, runSpring, SWIPE_DOMINANCE, SWIPE_SLOP, takeOver, VelocityTracker } from '../../utils/swipe';

interface Pull {
  x: number;
  y: number;
  base: number;
  origin: Element;
  mode?: 'pull' | 'hide';
  scrolling?: boolean;
  speed: VelocityTracker;
}

// Раскрытие по пройденному пути. При небольшом движении обратно значок не мигает.
const REVEAL = .84;
const RETRACT = .68;
const HIDE_SWIPE = 72;

type Stage = 0 | 1 | 2; // свёрнуто, истории, истории и архив

/** У списка только один вертикальный жест. Оба ряда делят его путь и скорость. */
export function useDialogPull(root: RefObject<HTMLElement>, enabled: boolean, index: number, order: string, empty: boolean) {
  // При смене папки шапка остаётся раскрытой, архив есть только на «Все».
  const keepStories = useRef(false);
  useLayoutEffect(() => {
    if (!enabled) keepStories.current = false;
    const screen = root.current;
    if (!enabled || !screen) return;
    const page = screen.querySelector(':scope > .swipe-pager > .swipe-pager__track')?.children[index];
    const list = page?.querySelector<HTMLElement>(':scope > :is(.messages__list, .messages__empty)');
    const strip = screen.querySelector<HTMLElement>('.story-strip');
    const rail = strip?.querySelector<HTMLElement>('.story-rail');
    const toggle = screen.querySelector<HTMLButtonElement>('.story-toggle');
    const heading = toggle?.parentElement;
    if (!list || !strip || !rail || !toggle || !heading) return;
    const row = list.querySelector<HTMLButtonElement>('.pull-archive');
    const content = row?.querySelector<HTMLElement>('.chat-item');

    let stories = rail.offsetHeight;
    let archive = content?.offsetHeight ?? 0;
    let offset = 0;
    let open: Stage = 0;
    let ready: Stage = 0;
    let pull: Pull | null = null;
    let stop: (() => void) | undefined;
    let stopFling: (() => void) | undefined;

    const arm = (stage: Stage) => {
      ready = stage;
      row?.toggleAttribute('data-ready', stage === 2);
    };

    // В кадре меняем только две высоты и долю раскрытия. Список чатов React не перерисовывает.
    const draw = (value: number) => {
      offset = Math.max(0, value);
      const visible = Math.min(stories, offset);
      const progress = String(stories ? visible / stories : 0);
      strip.style.height = visible + 'px';
      strip.style.setProperty('--unfold', progress);
      heading.style.setProperty('--unfold', progress);
      const expanded = stories > 0 && visible === stories;
      if (expanded !== strip.hasAttribute('data-open')) {
        strip.toggleAttribute('data-open', expanded);
        toggle.setAttribute('aria-expanded', String(expanded));
        if (!expanded) {
          // Перед скрытием возвращаем фокус из ленты на её кнопку в шапке.
          if (rail.contains(document.activeElement)) toggle.focus({ preventScroll: true });
          rail.scrollLeft = 0;
        }
      }
      rail.inert = !expanded;
      if (row && archive) {
        const extra = offset - visible;
        row.style.height = extra + 'px';
        row.style.setProperty('--pull', String(Math.min(1, extra / (archive * REVEAL))));
      }
    };

    const settle = (stage: Stage, velocity = 0, instant = false) => {
      stop?.();
      stop = undefined;
      open = stage;
      arm(stage);
      const to = stage === 2 ? stories + archive : stage === 1 ? stories : 0;
      const start = offset;
      if (instant || reducedMotion() || Math.abs(offset - to) < .1) {
        draw(to);
        return;
      }
      // На первой остановке пружина не должна приоткрывать следующий ряд.
      const speed = stage === 1 && start < to ? Math.min(velocity, (to - start) * .02) : velocity;
      stop = runSpring({
        from: start, to,
        velocity: Math.max(-700, Math.min(700, speed * 1000)),
        stiffness: 540, rest: .12,
        onFrame: draw, onDone: () => { stop = undefined; },
      });
    };

    settle(keepStories.current && list.scrollTop <= 0 ? 1 : 0, 0, true);

    const resize = new ResizeObserver(() => {
      const next = rail.offsetHeight;
      const nextArchive = content?.offsetHeight ?? 0;
      if (!next || (next === stories && nextArchive === archive)) return;
      stories = next;
      archive = nextArchive;
      if (!pull?.mode) settle(open, 0, true);
    });
    resize.observe(rail);
    if (content) resize.observe(content);

    const start = (target: EventTarget | null, x: number, y: number) => {
      stopFling?.();
      pull = null;
      if (!(target instanceof Element) || list.scrollTop > 0 || !stories ||
          target.closest('input, textarea, .sticky-tabs, .list-search, [data-no-swipe], [inert]')) return;
      pull = { origin: target, x, y, base: offset, speed: new VelocityTracker() };
    };

    const move = (event: TouchEvent | PointerEvent, x: number, y: number) => {
      const p = pull;
      if (!p) return;
      const dx = x - p.x;
      const dy = y - p.y;
      if (!p.mode) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= SWIPE_SLOP) return;
        // На обычных строках горизонтальный свайп принадлежит пейджеру.
        const hide = open === 2 && row?.contains(p.origin) && -dx > Math.abs(dy) * SWIPE_DOMINANCE;
        const vertical = Math.abs(dy) >= Math.abs(dx) * SWIPE_DOMINANCE && (dy > 0 || offset > 0);
        if ((!hide && !vertical) || list.scrollTop > 0 || !event.cancelable) {
          pull = null;
          return;
        }
        stop?.();
        stop = undefined;
        p.mode = hide ? 'hide' : 'pull';
        list.setAttribute('data-dragging', '');
        p.base = offset;
        if ('pointerId' in event) takeOver(list, p.origin, event);
      }
      if (event.cancelable) event.preventDefault();
      if (p.mode === 'hide' && row) {
        const shift = Math.max(0, -dx - SWIPE_SLOP);
        const reveal = shift <= HIDE_SWIPE ? shift : HIDE_SWIPE + elastic(shift - HIDE_SWIPE, 80);
        row.style.setProperty('--hide-x', -reveal + 'px');
        row.toggleAttribute('data-hide-ready', shift >= HIDE_SWIPE);
        return;
      }
      const distance = Math.sign(dy) * Math.max(0, Math.abs(dy) - SWIPE_SLOP);
      let raw = p.base + distance;
      // Лёгкое сопротивление на границе рядов помогает остановиться на историях.
      // Если тянем второй раз, сразу начинаем с архива.
      if (p.base < stories && raw > stories) {
        const extra = raw - stories;
        raw = stories + extra * extra / (extra + 24);
      }
      const limit = Math.max(stories + archive * .8, p.base);
      draw(raw <= limit ? raw : limit + elastic(raw - limit, stories * .55));
      // Вверх сначала уходит архив, затем лента. Остаток пути двигает чаты
      // в том же кадре. Обратное движение в пределах жеста возвращает всё на место.
      if (raw < 0 || p.scrolling) list.scrollTop = Math.max(0, -raw);
      p.scrolling = raw < 0;
      if (archive && offset >= stories + archive * (ready === 2 ? RETRACT : REVEAL)) arm(2);
      else arm(offset >= stories * (ready ? .48 : .56) ? 1 : 0);
      p.speed.push(event.timeStamp, Math.min(raw, offset));
    };

    const finish = (cancel = false) => {
      const p = pull;
      pull = null;
      if (!p?.mode) return;
      list.removeAttribute('data-dragging');
      if (p.mode === 'hide' && row) {
        const hide = !cancel && row.hasAttribute('data-hide-ready');
        row.style.removeProperty('--hide-x');
        row.removeAttribute('data-hide-ready');
        settle(hide ? 1 : 2);
        return;
      }
      if (cancel) list.scrollTop = 0;
      const velocity = cancel ? 0 : p.speed.velocity(performance.now());
      const show = cancel ? open : ready;
      const scrolling = offset === 0 && list.scrollTop > 0;
      settle(show, show ? velocity : Math.min(0, velocity));
      if (scrolling && velocity < 0 && !reducedMotion()) {
        stopFling = flingScroll(list, -velocity, 'y');
      }
    };

    // События касания продолжаются и после pointercancel от вертикальной прокрутки.
    const touchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return finish(true);
      start(e.target, e.touches[0].clientX, e.touches[0].clientY);
    };
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return finish(true);
      move(e, e.touches[0].clientX, e.touches[0].clientY);
    };
    const touchEnd = (e: TouchEvent) => finish(e.type === 'touchcancel');
    const mouseDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) start(e.target, e.clientX, e.clientY);
    };
    const mouseMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 1) move(e, e.clientX, e.clientY);
    };
    const mouseEnd = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.isTrusted) finish(e.type !== 'pointerup');
    };

    // Колесо и тачпад управляют теми же ступенями. Не даём инерции
    // предыдущей прокрутки открыть истории, когда список только достиг верха.
    let lastWheel = -Infinity;
    let wheelDistance = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || pull?.mode) return;
      stopFling?.();
      const now = performance.now();
      if (now - lastWheel > 180) wheelDistance = 0;
      lastWheel = now;
      if (list.scrollTop > 0) { wheelDistance = -Infinity; return; }
      const closing = e.deltaY > 0;
      if (closing ? !open : open === 2 || (open && !archive)) return;
      if (e.cancelable) e.preventDefault();
      if (!closing && wheelDistance === -Infinity) return;
      if (closing !== (wheelDistance > 0)) wheelDistance = 0;
      wheelDistance += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1);
      const step = open === (closing ? 2 : 1) ? archive : stories;
      if (Math.abs(wheelDistance) < step * (closing ? .4 : .56)) return;
      if (closing) settle(open === 2 && wheelDistance <= archive + stories * .45 ? 1 : 0);
      else settle(open || (archive > 0 && -wheelDistance >= stories + archive + 16) ? 2 : 1);
      wheelDistance = 0;
    };

    // Клавиатура и полоса прокрутки могут передвинуть список без жеста.
    const scroll = () => {
      if (pull?.mode || !open || list.scrollTop <= 0) return;
      const hideBoth = open === 1 || list.scrollTop >= archive + stories / 2;
      list.scrollTop = Math.max(0, list.scrollTop - (hideBoth ? offset : archive));
      settle(hideBoth ? 0 : 1);
    };

    // Tab должен показывать скрытую строку до нажатия Enter.
    const focus = () => {
      if (!row?.matches(':focus-visible')) return;
      list.scrollTop = 0;
      settle(2, 0, true);
    };
    const cancel = () => finish(true);
    const controller = new AbortController();
    const { signal } = controller;
    for (const host of [list, strip, toggle]) {
      host.addEventListener('touchstart', touchStart, { signal, passive: true });
      host.addEventListener('touchmove', touchMove, { signal, passive: false });
      host.addEventListener('touchend', touchEnd, { signal });
      host.addEventListener('touchcancel', touchEnd, { signal });
      host.addEventListener('pointerdown', mouseDown, { signal });
      host.addEventListener('pointermove', mouseMove, { signal });
      host.addEventListener('pointerup', mouseEnd, { signal });
      host.addEventListener('pointercancel', mouseEnd, { signal });
      host.addEventListener('lostpointercapture', mouseEnd, { signal });
      host.addEventListener('wheel', wheel, { signal, passive: false });
    }
    list.addEventListener('scroll', scroll, { signal, passive: true });
    row?.addEventListener('focus', focus, { signal });
    toggle.addEventListener('click', () => {
      if (!open) list.scrollTop = 0;
      settle(open ? 0 : 1);
    }, { signal });
    window.addEventListener('blur', cancel, { signal });
    return () => {
      stop?.();
      stopFling?.();
      keepStories.current = open > 0;
      row?.style.removeProperty('--hide-x');
      row?.removeAttribute('data-hide-ready');
      resize.disconnect();
      controller.abort();
      list.removeAttribute('data-dragging');
      arm(0);
      draw(0);
    };
  }, [root, enabled, index, order, empty]);
}
