import { cancelPanelMove, movingTo, moveToPanel, usePanelMotion } from './DocumentMotion';
import { chipGreen } from '../Chip/collectionPaint';
import { isWhiteBackground } from '../../utils/appearance';
import { useLayoutEffect, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from 'react';
import { type LibraryItem } from '../../data/library';
import { edgeTouch, reducedMotion, SWIPE_DOMINANCE, SWIPE_SLOP, swipeCommits, VelocityTracker } from '../../utils/swipe';
import { CompletionCover } from './CompletionCover';
import { TestHeader } from './TestHeader';
import { Chip } from '../Chip/Chip';
import { useChipPill } from '../../utils/useChipPill';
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
  const sentTitle = navigation.kind === 'task' ? 'Отправленное задание' : 'Отправленный тест';
  return <TestFeed {...navigation} phase={locked ? sentTitle : 'Настройка'} hideCover sections={[
    ['Настройки', setup], ['Описание', description], ['Материалы', materials],
  ]} />;
}

export function TestFeed({ test, kind = 'test', phase, hideCover, position, onBack, sections, endAnchor }: FeedNavigation & {
  phase: string;
  hideCover?: boolean;
  sections: [string, ReactNode][];
  /** Начало заключительной части может находиться в последней записи бланка. */
  endAnchor?: (previous: HTMLElement) => HTMLElement | undefined;
}) {
  const indexed = sections.length > 1;
  const anchor = useRef<HTMLElement>();
  const jumping = useRef(false);
  const scroll = usePanelMotion<HTMLDivElement>();
  const bar = useRef<HTMLElement>(null);
  const white = isWhiteBackground();
  const { row: nav, onPosition } = useChipPill();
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
    const last = parts[parts.length - 1];
    const previous = parts[parts.length - 2];
    anchor.current = previous && endAnchor?.(previous);
    let lead = 0;
    let settle: number | undefined;
    const release = () => {
      window.clearTimeout(settle);
      jumping.current = false;
    };
    const sync = () => {
      const y = page.scrollTop;
      position.current = y;
      const destination = movingTo(page);
      if (destination !== undefined) {
        setActive(Number(destination));
        return;
      }
      const edge = y + head.offsetHeight + (links?.offsetHeight ?? 0) + 1;
      // При переходе через несколько разделов не подсвечиваем промежуточные.
      if (jumping.current) {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => { release(); sync(); }, 140);
        return;
      }
      const end = y + page.clientHeight >= page.scrollHeight - 1;
      const index = parts.reduce((current, part, i) => {
        const top = part === last ? part.offsetTop - lead : part.offsetTop;
        return edge >= top ? i : current;
      }, 0);
      // В задании из одного блока обе ссылки ведут к одному и тому же ответу.
      if (lead && last.offsetTop - lead === previous.offsetTop && Math.abs(edge - previous.offsetTop) <= 2) {
        setActive(current => current === parts.length - 1 ? current : parts.length - 2);
      } else {
        setActive(end ? parts.length - 1 : index);
      }
    };
    // В отчёте окончание начинается внутри заполненного бланка. Учитываем
    // вложенные записи и не добавляем лишний экран после последнего ответа.
    const measure = () => {
      if (!anchor.current) return;
      let top = 0;
      for (let node: HTMLElement | null = anchor.current; node && node !== page; node = node.offsetParent as HTMLElement | null) {
        top += node.offsetTop;
      }
      const gap = parseFloat(getComputedStyle(last).paddingTop) || 0;
      lead = Math.max(0, last.offsetTop - top + gap);
      last.style.setProperty('--feed-lead', lead + 'px');
    };
    measure();
    page.scrollTop = position.current;
    sync();
    const observer = new ResizeObserver(() => { measure(); sync(); });
    if (anchor.current) observer.observe(anchor.current);
    if (links) observer.observe(links);
    [page, head, intro, ...parts].forEach(part => observer.observe(part));
    const interrupt = () => {
      release();
      if (movingTo(page) !== undefined) {
        cancelPanelMove(page);
        sync();
      }
    };
    page.addEventListener('wheel', interrupt, { passive: true });
    page.addEventListener('pointerdown', interrupt);
    page.addEventListener('keydown', interrupt);
    page.addEventListener('scroll', sync, { passive: true });
    return () => {
      page.removeEventListener('scroll', sync);
      release();
      page.removeEventListener('wheel', interrupt);
      page.removeEventListener('pointerdown', interrupt);
      page.removeEventListener('keydown', interrupt);
      observer.disconnect();
    };
  }, [position, hideCover, indexed, endAnchor]);

  function jump(index: number) {
    const page = scroll.current;
    const part = page?.querySelector<HTMLElement>(`[data-feed-part="${index}"]`);
    if (!page || !part) return;
    setActive(index);
    if (white) return moveToPanel(page, part, 'start', index === sections.length - 1 ? anchor.current : undefined);
    jumping.current = true;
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
    <div className="test-feed" data-single={!indexed || undefined}>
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
          <div ref={nav} data-hscroll={white || undefined} className="screen-header__chips ts-settings-chips">
            <span className="chips-pill" aria-hidden="true" />
            {sections.map(([name], i) => (
              <Chip key={name} paint={white ? chipGreen : undefined} tone="chat" follow active={active === i} onClick={() => jump(i)}>{name}</Chip>
            ))}
          </div>
        </nav>}
        {sections.map(([name, content], i) => (
          <section key={name} data-feed-part={i} aria-label={name}>
            {content}
          </section>
        ))}
      </div>
    </div>
  );
}
