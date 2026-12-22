import { useLayoutEffect, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from 'react';
import { type LibraryItem } from '../../data/library';
import { edgeTouch, reducedMotion, SWIPE_DOMINANCE, SWIPE_SLOP, swipeCommits, VelocityTracker } from '../../utils/swipe';
import { CompletionCover } from './CompletionCover';
import { TestHeader } from './TestHeader';
import { Chip } from '../Chip/Chip';
import { useChipPill } from '../../utils/useChipPill';
import { ScrollDownButton, SHOW_FROM } from '../ScrollHost/ScrollHost';
import './TestSettingsFeed.css';

export function TestInfoRow({ icon, label, value }: {
  icon: 'calendar' | 'history' | 'stopwatch-play' | 'balloon' | 'clipboard' | 'clipboard-list';
  label: string;
  value?: string | number;
}) {
  if (value == null || value === '') return null;
  return (
    <li className="ts-row ts-row--info">
      <span className="ts-row__icon" data-icon={icon} aria-hidden="true" />
      <span className="ts-row__label">{label}</span>
      <span className="ts-row__value">{value}</span>
    </li>
  );
}

export interface FeedNavigation {
  test: LibraryItem;
  kind?: 'test' | 'task';
  position: MutableRefObject<number>;
  onBack: () => void;
}

interface FeedProps extends FeedNavigation {
  locked: boolean;
  setup: ReactNode;
  description: ReactNode;
  materials: ReactNode;
}

export function TestSettingsFeed({ setup, description, materials, locked, ...navigation }: FeedProps) {
  return <TestFeed {...navigation} phase="Настройка" hideCover status={locked ? (navigation.kind === 'task' ? 'Отправленное задание' : 'Отправленный тест') : undefined} sections={[
    ['Настройки', setup], ['Описание', description], ['Материалы', materials],
  ]} />;
}

export function TestFeed({ test, kind = 'test', phase, hideCover, status, position, onBack, sections }: FeedNavigation & {
  phase: string;
  hideCover?: boolean;
  status?: string;
  sections: [string, ReactNode][];
}) {
  const indexed = sections.length > 1;
  const jumping = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const { row: nav, onPosition } = useChipPill();
  const [far, setFar] = useState(false);
  const [active, setActive] = useState(0);
  const swiped = useRef(false);
  const gesture = useRef<{ id: number; x: number; y: number; speed: VelocityTracker } | null>(null);

  useLayoutEffect(() => onPosition(active), [active, onPosition]);

  // Все координаты считаем от начала ленты. У последнего раздела
  // может не хватить высоты, чтобы подняться до строки навигации.
  useLayoutEffect(() => {
    const page = scroll.current!;
    const head = bar.current!;
    const links = page.querySelector<HTMLElement>('.test-feed__links');
    const intro = page.querySelector<HTMLElement>('.test-feed__intro')!;
    const parts = Array.from(page.querySelectorAll<HTMLElement>('[data-feed-part]'));
    const down = page.parentElement?.querySelector<HTMLElement>('.scroll-host__down');
    const controls = Array.from(page.querySelectorAll<HTMLElement>('.blank-answer__radio, .switch'));
    let settle: number | undefined;
    const release = () => {
      window.clearTimeout(settle);
      jumping.current = false;
    };
    const sync = () => {
      const y = page.scrollTop;
      position.current = y;
      head.toggleAttribute('data-solid', hideCover || y > head.offsetHeight);
      const edge = y + head.offsetHeight + (links?.offsetHeight ?? 0) + 1;
      // Не перекрываем правые метки и переключатели плавающей стрелкой.
      const far = page.scrollHeight - page.clientHeight - y > SHOW_FROM;
      const blocked = far && down && controls.some(control => {
        const top = control.getBoundingClientRect().top - page.getBoundingClientRect().top;
        return top < down.offsetTop + down.offsetHeight && top + control.offsetHeight > down.offsetTop;
      });
      setFar(far && !blocked);
      // При переходе через несколько разделов не подсвечиваем промежуточные.
      if (jumping.current) {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => { release(); sync(); }, 140);
        return;
      }
      const end = y + page.clientHeight >= page.scrollHeight - 1;
      setActive(end ? parts.length - 1 : parts.reduce((current, part, i) => edge >= part.offsetTop ? i : current, 0));
    };
    page.scrollTop = position.current;
    sync();
    const observer = new ResizeObserver(sync);
    if (links) observer.observe(links);
    [page, head, intro, ...parts].forEach(part => observer.observe(part));
    page.addEventListener('wheel', release, { passive: true });
    page.addEventListener('pointerdown', release);
    page.addEventListener('scroll', sync, { passive: true });
    return () => {
      page.removeEventListener('scroll', sync);
      release();
      page.removeEventListener('wheel', release);
      page.removeEventListener('pointerdown', release);
      observer.disconnect();
    };
  }, [position, hideCover, indexed]);

  function jump(index: number) {
    const page = scroll.current;
    const part = page?.querySelector<HTMLElement>(`[data-feed-part="${index}"]`);
    if (!page || !part) return;
    jumping.current = true;
    setActive(index);
    // Меняем только положение ленты, даже если ниже видимой области есть другие слои.
    const inset = parseFloat(getComputedStyle(page).scrollPaddingTop) || 0;
    page.scrollTo({ top: part.offsetTop - inset, behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  // Жест от края обрабатывает приложение. Вертикальная прокрутка и редактирование
  // текста не должны переключать раздел, даже если палец затем ушёл в сторону.
  function startSwipe(e: PointerEvent<HTMLDivElement>) {
    gesture.current = null;
    swiped.current = false;
    if (!indexed || !e.isPrimary || e.button !== 0 || edgeTouch.active || !(e.target instanceof Element)) return;
    if (e.target.closest('textarea, select, [contenteditable], input:not([type="radio"], [type="checkbox"]), [data-no-swipe], [data-hscroll], [role="dialog"]')) return;
    const speed = new VelocityTracker();
    speed.push(e.timeStamp, e.clientX);
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, speed };
  }

  function trackSwipe(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dy = Math.abs(e.clientY - g.y);
    if (dy > SWIPE_SLOP && dy * SWIPE_DOMINANCE >= Math.abs(e.clientX - g.x)) {
      gesture.current = null;
      return;
    }
    g.speed.push(e.timeStamp, e.clientX);
  }

  function finishSwipe(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== e.pointerId || edgeTouch.active || window.getSelection()?.isCollapsed === false) return;
    const dx = e.clientX - g.x;
    const distance = Math.abs(dx);
    if (distance <= SWIPE_SLOP * 2 || distance <= Math.abs(e.clientY - g.y) * SWIPE_DOMINANCE) return;
    swiped.current = true;
    const direction = Math.sign(dx);
    const next = active - direction;
    if (next >= 0 && next < sections.length && swipeCommits(distance, direction * g.speed.velocity(e.timeStamp), e.currentTarget.clientWidth)) {
      jump(next);
    }
  }

  return (
    <div className="test-feed" data-settings={hideCover || undefined} data-single={!indexed || undefined}>
      <TestHeader test={test} kind={kind} status={phase} barRef={bar} onBack={onBack} />
      <div className="test-settings__scroll test-feed__page" ref={scroll} data-no-swipe-back={indexed || undefined}
        onPointerDownCapture={startSwipe} onPointerMoveCapture={trackSwipe}
        onPointerUpCapture={finishSwipe} onPointerCancelCapture={() => { gesture.current = null; }}
        onClickCapture={e => {
          if (swiped.current && e.detail > 0) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}>
        <div className="test-feed__intro">
          {!hideCover && <CompletionCover item={test} />}
        </div>
        {indexed && <nav className="test-feed__links" aria-label={kind === 'task' ? 'Разделы задания' : 'Разделы теста'}>
          <div ref={nav} className="screen-header__chips ts-settings-chips">
            <span className="chips-pill" aria-hidden="true" />
            {sections.map(([name], i) => (
              <Chip key={name} tone="chat" follow active={active === i} onClick={() => jump(i)}>{name}</Chip>
            ))}
          </div>
        </nav>}
        {sections.map(([name, content], i) => (
          <section key={name} data-feed-part={i} aria-label={name}>
            {i === 0 && status && <p className="test-feed__status">{status}</p>}
            {content}
          </section>
        ))}
      </div>
      <ScrollDownButton far={far} label="Отмотать вниз" onClick={() => {
        const page = scroll.current;
        page?.scrollTo({ top: page.scrollHeight, behavior: reducedMotion() ? 'instant' : 'smooth' });
      }} />
    </div>
  );
}
