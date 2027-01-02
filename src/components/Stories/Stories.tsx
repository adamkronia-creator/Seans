import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { addStory, isSeen, markSeen, STORY_BACKGROUNDS, type StoryAuthor } from '../../data/stories';
import { useAvatarSrc } from '../../data/profile';
import { navigate } from '../../router';
import { Avatar } from '../Avatar/Avatar';
import { cycleFocus } from '../../utils/cycleFocus';
import { reducedMotion } from '../../utils/swipe';
import { IconCloseMk } from '../ChatItem/ChatIcons';
import { useStoryGestures } from './useStoryGestures';
import './Stories.css';

/** Сколько длится одна история */
const STORY_MS = 5000;

export type StoryOverlay = { opener?: HTMLElement | null; queue: StoryAuthor[]; startId: string; origin: { x: number; y: number } };

export function storyOverlayFrom(queue: StoryAuthor[], startId: string, anchor: HTMLElement): StoryOverlay {
  const from = anchor.getBoundingClientRect();
  const screen = anchor.closest('.screen')!.getBoundingClientRect();
  return { queue, startId, opener: anchor.closest<HTMLElement>('button, [tabindex]'), origin: { x: from.left + from.width / 2 - screen.left, y: from.top + from.height / 2 - screen.top } };
}

const firstName = (name: string) => name.split(' ')[0];

/**
 * Просмотр историй на весь экран: полоски времени сверху, имя и «закрыть», текст на градиенте. Нажатие справа — дальше, слева — назад;
 * пока палец держит историю, время стоит. Закончились истории человека — идёт следующий, потом просмотр закрывается.
 * Жесты (useStoryGestures): вниз — закрыть, влево и вправо — следующий и предыдущий человек. Просмотр вырастает из круга, на который
 * нажали, и сжимается при закрытии; новый человек въезжает с той стороны, куда провели.
 */
export function StoryViewer({ queue, startId, startStory, origin, opener, onClose }: StoryOverlay & {
  /** Если номер не задан, открываем первую непросмотренную историю. */
  startStory?: number;
  onClose: () => void;
}) {
  const [a, setA] = useState(Math.max(0, queue.findIndex((x) => x.id === startId)));
  const first = queue[a].stories.findIndex((s) => !isSeen(s.id));
  const [s, setS] = useState(startStory ?? Math.max(0, first));
  const [paused, setPaused] = useState(false);
  /** Идёт уход (кнопка, Escape, конец историй): ждём конца анимации и только потом убираем просмотр */
  const [closing, setClosing] = useState(false);
  /** Какое движение карточки идёт сейчас: 'open' — вырастает из круга, 'next' и 'prev' — новый человек въезжает справа или слева; конец анимации снимает */
  const [motion, setMotion] = useState<'open' | 'next' | 'prev' | null>(reducedMotion() ? null : 'open');
  const me = useAvatarSrc();
  const author = queue[a];
  const story = author.stories[Math.min(s, author.stories.length - 1)];
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewer = card.current;
    const trigger = opener ?? document.activeElement;
    viewer?.querySelector<HTMLButtonElement>('.story-view__close')?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.closest('[inert], [aria-hidden=true]')
        && (viewer?.contains(document.activeElement) || document.activeElement === document.body)) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [opener]);

  const close = () => {
    if (closing) return;
    if (reducedMotion()) {
      onClose();
      return;
    }
    setMotion(null);
    setClosing(true);
  };
  const goAuthor = (to: number, dir: 'next' | 'prev') => {
    setA(to);
    setS(0);
    setMotion(reducedMotion() ? null : dir);
  };
  const next = () => {
    if (s < author.stories.length - 1) setS(s + 1);
    else if (a < queue.length - 1) goAuthor(a + 1, 'next');
    else close();
  };
  const prev = () => {
    if (s > 0) setS(s - 1);
    else if (a > 0) goAuthor(a - 1, 'prev');
  };

  const gestures = useStoryGestures(stage, card, {
    canStep: (dir) => (dir > 0 ? a < queue.length - 1 : a > 0),
    step: (dir) => goAuthor(a + dir, dir > 0 ? 'next' : 'prev'),
    close: onClose,
    // Палец взял карточку: вырастание или въезд, которые ещё шли, остановлены, их метка не должна остаться и сыграть второй раз
    grab: () => setMotion(null),
  });
  // Новый человек уже нарисован: карточку, ушедшую за край под пальцем, возвращаем на место (до кадра, без мигания старой)
  useLayoutEffect(() => {
    gestures.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a]);

  // Просмотренной история считается, когда её показали
  useEffect(() => {
    markSeen(story.id);
    elapsed.current = 0;
  }, [story.id]);

  // Время: полоска текущей истории заполняется за STORY_MS, на паузе стоит
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!paused && !closing) elapsed.current += now - last;
      last = now;
      bar.current?.style.setProperty('--p', String(Math.min(1, elapsed.current / STORY_MS)));
      if (elapsed.current >= STORY_MS) next();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id, paused, closing, a, s]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Tab' && card.current) cycleFocus(e, card.current);
      else if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, s, closing]);

  const mine = author.id === 'me';
  return (
    <div
      ref={stage}
      className={`story-stage${closing ? ' story-stage--closing' : ''}`}
      data-no-swipe
      style={{ '--story-x': `${origin.x}px`, '--story-y': `${origin.y}px` } as React.CSSProperties}
      onAnimationEnd={(e) => {
        if (closing && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={card}
        className="story-view"
        data-motion={motion ?? undefined}
        role="dialog"
        aria-modal="true"
        aria-label={`Истории: ${author.name}`}
        style={{ background: STORY_BACKGROUNDS[story.bg % STORY_BACKGROUNDS.length] }}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setMotion(null);
        }}
      >
        <div className="story-view__bars">
          {author.stories.map((st, i) => (
            <span key={st.id} className="story-view__bar">
              <span ref={i === s ? bar : undefined} className="story-view__fill" style={i < s ? ({ '--p': 1 } as React.CSSProperties) : i > s ? ({ '--p': 0 } as React.CSSProperties) : undefined} />
            </span>
          ))}
        </div>
        <div className="story-view__head">
          <Avatar src={mine ? me : author.avatar} />
          <span className="story-view__who">
            <span className="story-view__name">{author.name}</span>
            <span className="story-view__ago">{story.ago}</span>
          </span>
          <button type="button" className="story-view__close" aria-label="Закрыть" onClick={close}>
            <IconCloseMk />
          </button>
        </div>
        <div
          className="story-view__body"
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerCancel={() => setPaused(false)}
          // Мышь, ушедшая за край с зажатой кнопкой, паузу снимает; у касания «уход» приходит и пока карточку ведёт жест, паузу держит палец
          onPointerLeave={(e) => e.pointerType === 'mouse' && setPaused(false)}
        >
          <button type="button" className="story-view__tap story-view__tap--prev" aria-label="Назад" onClick={prev} />
          <button type="button" className="story-view__tap story-view__tap--next" aria-label="Дальше" onClick={next} />
          <p key={story.id} className="story-view__text">
            {story.text}
          </p>
        </div>
        {!mine && (
          <button
            type="button"
            className="story-view__reply"
            onClick={() => {
              onClose();
              navigate(`/chat/${author.id}`);
            }}
          >
            Написать {firstName(author.name)}
          </button>
        )}
      </div>
    </div>
  );
}

/** Новая история: текст и фон из пяти градиентов */
export function StoryComposer({ onClose, onDone, renderPanel }: {
  onClose: () => void;
  onDone: () => void;
  renderPanel?: (field: ReactNode, colors: ReactNode, publish: () => void, ready: boolean) => ReactNode;
}) {
  const [text, setText] = useState('');
  const [bg, setBg] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  const publish = () => {
    const t = text.trim();
    if (!t) return;
    addStory(t, bg);
    onDone();
  };
  const editor = (
    <textarea ref={field} className="story-compose__field" value={text} maxLength={140} placeholder="Что у вас нового?"
      onChange={(e) => setText(e.target.value)} />
  );
  const colors = (
    <div className="story-compose__swatches" role="radiogroup" aria-label="Фон">
      {STORY_BACKGROUNDS.map((g, i) => (
        <button key={g} type="button" role="radio" aria-checked={bg === i} aria-label={`Фон ${i + 1}`} className="story-compose__swatch" data-on={bg === i || undefined} style={{ background: g }} onClick={() => setBg(i)} />
      ))}
    </div>
  );
  if (renderPanel) return renderPanel(
    <div className="story-compose__canvas">
      {STORY_BACKGROUNDS.map((background, i) => (
        <span key={background} aria-hidden="true" data-on={bg === i || undefined} style={{ background }} />
      ))}
      {editor}
    </div>,
    colors, publish, Boolean(text.trim()),
  );
  return (
    <div className="story-view story-compose" role="dialog" aria-modal="true" aria-label="Новая история" style={{ background: STORY_BACKGROUNDS[bg] }}>
      <div className="story-view__head">
        <span className="story-view__who">
          <span className="story-view__name">Новая история</span>
        </span>
        <button type="button" className="story-view__close" aria-label="Закрыть" onClick={onClose}>
          <IconCloseMk />
        </button>
      </div>
      {editor}
      <div className="story-compose__bottom">
        {colors}
        <button type="button" className="story-view__reply" disabled={!text.trim()} onClick={publish}>
          Опубликовать
        </button>
      </div>
    </div>
  );
}
