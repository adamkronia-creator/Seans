import { reducedMotion } from '../../utils/swipe';

// Положение поля относительно видимой части страницы. Браузер может менять
// высоту всей страницы, только visualViewport или обе величины по очереди.
export function composerMotion(wrap: HTMLElement, page: HTMLElement) {
  let edge: number | undefined;
  let width = page.clientWidth;
  let motion: Animation | undefined;
  let rows: Animation[] = [];
  const cancel = () => {
    if (motion) {
      motion.onfinish = null;
      motion.cancel();
    }
    motion = undefined;
    rows.forEach(animation => animation.cancel());
    rows = [];
  };

  function update(layout: () => void) {
    const picker = wrap.querySelector<HTMLElement>('.composer-picker');
    const next = page.clientHeight - (picker?.offsetHeight ?? 0);
    const delta = (edge ?? next) - next;
    edge = next;
    const rotated = width !== page.clientWidth;
    width = page.clientWidth;

    if (!picker || rotated || reducedMotion()) {
      cancel();
      layout();
      return;
    }
    // За плавным движением системной клавиатуры следуем напрямую.
    // Мелкая поправка Android не должна останавливать уже начатый переход.
    const running = motion?.playState === 'running';
    if (Math.abs(delta) < (running ? 5 : 72)) {
      layout();
      return;
    }

    // Перестраиваем ленту ровно один раз. В следующих кадрах двигаются
    // только слои. При смене направления продолжаем с видимого положения.
    const groups = page.querySelectorAll<HTMLElement>('.chat__messages > .chat__group');
    const anchor = groups[0];
    const before = anchor?.getBoundingClientRect().top;
    const from = wrap.getBoundingClientRect().top + delta;
    cancel();
    layout();
    const shift = from - wrap.getBoundingClientRect().top;
    const scroll = anchor && before !== undefined ? before - anchor.getBoundingClientRect().top : 0;
    const duration = Math.min(250, 120 + Math.abs(shift) * .45);
    const slide = (node: HTMLElement, y: number) => node.animate(
      [{ transform: `translateY(${y}px)` }, { transform: 'translateY(0)' }],
      { duration, easing: 'cubic-bezier(.25,.15,.25,1)' },
    );
    motion = slide(wrap, shift);
    if (scroll) rows = Array.from(groups, group => slide(group, scroll));
    page.querySelectorAll<HTMLElement>('.chat__down[data-shown]').forEach(button => rows.push(slide(button, shift)));
    motion.onfinish = () => {
      motion = undefined;
      rows = [];
    };
  }
  return { update, cancel };
}
