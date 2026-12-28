import { useLayoutEffect, type RefObject } from 'react';
import { elastic, reducedMotion, runSpring, SWIPE_DOMINANCE, SWIPE_SLOP, takeOver, VelocityTracker } from '../../utils/swipe';

interface Pull {
  x: number;
  y: number;
  base: number;
  origin: Element;
  tracking: boolean;
  speed: VelocityTracker;
}

// Раскрытие по пройденному пути. При небольшом движении обратно значок не мигает.
const REVEAL = .84;
const RETRACT = .68;
const HIDE_SCROLL = .3;

type Stage = 0 | 1 | 2; // свёрнуто, истории, истории и архив

/** У списка только один вертикальный жест. Оба ряда делят его путь и скорость. */
export function useDialogPull(root: RefObject<HTMLElement>, enabled: boolean, index: number, order: string, empty: boolean) {
  useLayoutEffect(() => {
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
    let scrollTimer: number | undefined;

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
        if (!expanded) rail.scrollLeft = 0;
      }
      rail.inert = !expanded;
      if (row && archive) {
        const extra = offset - visible;
        row.style.height = extra + 'px';
        row.style.setProperty('--pull', String(Math.min(1, extra / (archive * REVEAL))));
      }
    };
    draw(0);

    const settle = (stage: Stage, velocity = 0, instant = false) => {
      stop?.();
      stop = undefined;
      open = stage;
      arm(stage);
      const to = stage === 2 ? stories + archive : stage === 1 ? stories : 0;
      const start = offset;
      // Вычитаем уже пройденный путь по мере закрытия, чтобы чаты не смещались дважды.
      const covered = Math.min(start - to, list.scrollTop);
      let compensated = 0;
      const apply = (value: number) => {
        if (covered > 0) {
          const shift = Math.round(covered * (start - value) / (start - to));
          if (shift !== compensated) list.scrollTop -= shift - compensated;
          compensated = shift;
        }
        draw(value);
      };
      if (instant || reducedMotion() || Math.abs(offset - to) < .1) {
        apply(to);
        return;
      }
      // На первой остановке пружина не должна приоткрывать следующий ряд.
      const speed = stage === 1 && start < to ? Math.min(velocity, (to - start) * .02) : velocity;
      stop = runSpring({
        from: start, to,
        velocity: Math.max(-700, Math.min(700, speed * 1000)),
        stiffness: 540, rest: .12,
        onFrame: apply, onDone: () => { stop = undefined; },
      });
    };

    const resize = new ResizeObserver(() => {
      const next = rail.offsetHeight;
      const nextArchive = content?.offsetHeight ?? 0;
      if (!next || (next === stories && nextArchive === archive)) return;
      stories = next;
      archive = nextArchive;
      if (!pull?.tracking) settle(open, 0, true);
    });
    resize.observe(rail);
    if (content) resize.observe(content);

    const canScroll = () => list.scrollHeight - list.clientHeight >= stories * HIDE_SCROLL;
    const start = (target: EventTarget | null, x: number, y: number) => {
      pull = null;
      if (!(target instanceof Element) || list.scrollTop > 0 || !stories ||
          target.closest('input, textarea, .sticky-tabs, .list-search, [data-no-swipe], [inert]')) return;
      pull = { origin: target, x, y, base: offset, tracking: false, speed: new VelocityTracker() };
    };

    const move = (event: TouchEvent | PointerEvent, x: number, y: number) => {
      const p = pull;
      if (!p) return;
      const dy = y - p.y;
      if (!p.tracking) {
        const dx = x - p.x;
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= SWIPE_SLOP) return;
        // Прокрутка вверх и свайп в соседнюю папку остаются у браузера и SwipePager.
        const nativeUp = dy < 0 && (!open || ('touches' in event && canScroll()));
        if (nativeUp || Math.abs(dy) < Math.abs(dx) * SWIPE_DOMINANCE || list.scrollTop > 0 || !event.cancelable) {
          pull = null;
          return;
        }
        stop?.();
        stop = undefined;
        p.tracking = true;
        list.setAttribute('data-dragging', '');
        p.base = offset;
        if ('pointerId' in event) takeOver(list, p.origin, event);
      }
      if (event.cancelable) event.preventDefault();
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
      if (archive && offset >= stories + archive * (ready === 2 ? RETRACT : REVEAL)) arm(2);
      else arm(offset >= stories * (ready ? .36 : .56) ? 1 : 0);
      p.speed.push(event.timeStamp, offset);
    };

    const finish = (cancel = false) => {
      const p = pull;
      pull = null;
      if (!p?.tracking) return;
      list.removeAttribute('data-dragging');
      const velocity = cancel ? 0 : p.speed.velocity(performance.now());
      const show = cancel ? open : ready;
      settle(show, show ? velocity : Math.min(0, velocity));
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

    let lastWheel = -Infinity;
    // Короткое движение вверх сворачивает один ряд, длинное — оба.
    const scrollEnd = () => {
      window.clearTimeout(scrollTimer);
      if (!open || pull?.tracking || list.scrollTop < stories * HIDE_SCROLL) return;
      // Программная коррекция scrollTop при закрытии архива сама вызывает scrollend.
      if (stop && open === 1 && offset > stories) return;
      // inertiaScroll меняет scrollTop каждый кадр. Пропускаем первые scrollend,
      // чтобы оценить полный шаг колеса и не остановить прокрутку на полпути.
      const remaining = lastWheel + 320 - performance.now();
      if (remaining > 0) {
        scrollTimer = window.setTimeout(scrollEnd, remaining);
        return;
      }
      const stage = open === 2 && list.scrollTop < archive + stories * HIDE_SCROLL ? 1 : 0;
      settle(stage);
    };
    const scroll = () => {
      if (!open || 'onscrollend' in list) return;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(scrollEnd, 160);
    };

    // Не открывать от хвоста инерции тачпада, когда список только что докрутился вверх.
    let wheelDistance = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || pull?.tracking) return;
      const now = performance.now();
      if (now - lastWheel > 180) wheelDistance = 0;
      lastWheel = now;
      if (list.scrollTop > 0) { wheelDistance = -Infinity; return; }
      if (e.deltaY > 0) {
        wheelDistance = 0;
        if (open && !canScroll()) settle(open === 2 ? 1 : 0);
        return;
      }
      if (open === 2 || (open && !archive)) return;
      wheelDistance -= e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1);
      if (wheelDistance >= (open ? archive : stories) * .6) {
        wheelDistance = 0;
        settle(open ? 2 : 1);
      }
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
    list.addEventListener('touchstart', touchStart, { signal, passive: true });
    list.addEventListener('touchmove', touchMove, { signal, passive: false });
    list.addEventListener('touchend', touchEnd, { signal });
    list.addEventListener('touchcancel', touchEnd, { signal });
    list.addEventListener('pointerdown', mouseDown, { signal });
    list.addEventListener('pointermove', mouseMove, { signal });
    list.addEventListener('pointerup', mouseEnd, { signal });
    list.addEventListener('pointercancel', mouseEnd, { signal });
    list.addEventListener('lostpointercapture', mouseEnd, { signal });
    list.addEventListener('wheel', wheel, { signal, passive: true });
    list.addEventListener('scroll', scroll, { signal, passive: true });
    list.addEventListener('scrollend', scrollEnd, { signal });
    row?.addEventListener('focus', focus, { signal });
    toggle.addEventListener('click', () => {
      if (!open) list.scrollTop = 0;
      settle(open ? 0 : 1);
    }, { signal });
    window.addEventListener('blur', cancel, { signal });
    return () => {
      stop?.();
      window.clearTimeout(scrollTimer);
      resize.disconnect();
      controller.abort();
      list.removeAttribute('data-dragging');
      arm(0);
      draw(0);
    };
  }, [root, enabled, index, order, empty]);
}
