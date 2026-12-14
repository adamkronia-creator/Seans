import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import './EmojiPanel.css';

/** Категории панели: знак на вкладке и название (для подписи раздела и экранных программ) */
const GROUPS: Record<EmojiGroupId | 'recent', { tab: string; title: string }> = {
  recent: { tab: '🕘', title: 'Недавние' },
  smileys: { tab: '😀', title: 'Смайлики и эмоции' },
  people: { tab: '👋', title: 'Люди и жесты' },
  animals: { tab: '🐱', title: 'Животные и природа' },
  food: { tab: '🍎', title: 'Еда и напитки' },
  travel: { tab: '🚗', title: 'Путешествия и места' },
  activities: { tab: '⚽', title: 'Занятия и спорт' },
  objects: { tab: '💡', title: 'Предметы' },
  symbols: { tab: '❤️', title: 'Символы' },
  flags: { tab: '🏳️', title: 'Флаги' },
};

const RECENT_KEY = 'seans-emoji-recent';
const RECENT_MAX = 24;

const readRecent = (): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((e) => typeof e === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};

const writeRecent = (list: string[]) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* хранилище недоступно: недавние живут до перезагрузки */
  }
};

interface EmojiPanelProps {
  onPick: (emoji: string) => void;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
function EmojiGrid({ emojis, active, onPick }: {
  emojis: string[];
  active: boolean;
  onPick: (emoji: string) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = grid.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: node.closest('.emoji-panel__scroll'),
      rootMargin: '200px 0px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={grid} className="emoji-panel__grid" style={{ height: `calc(${Math.ceil(emojis.length / 8)} * var(--size-touch))` }}>
      {(near || active) && emojis.map((emoji) => (
        <button key={emoji} type="button" className="emoji-panel__item" onClick={() => onPick(emoji)}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

/**
 * Панель эмодзи как в Telegram: сверху вкладки категорий, ниже все категории подряд с заголовками.
 * Нажатие на вкладку прокручивает к категории, прокрутка подсвечивает вкладку текущей. «Недавние» запоминаются на устройстве.
 * Набор (≈1 900 знаков) подгружается при первом открытии, чтобы не утяжелять чат.
 */
export function EmojiPanel({ onPick }: EmojiPanelProps) {
  const [groups, setGroups] = useState<{ id: EmojiGroupId; emojis: string[] }[] | null>(null);
  // Недавние читаются при открытии панели: пока она открыта, плитки под пальцем не прыгают
  const [recent] = useState<string[]>(readRecent);
  const [current, setCurrent] = useState<EmojiGroupId | 'recent'>(recent.length > 0 ? 'recent' : 'smileys');
  const scroller = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number; index: number; horizontal?: boolean }>();
  const slide = useRef<Animation>();
  const moved = useRef(false);
  const tabs = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + tab.offsetWidth > strip.clientWidth) {
      strip.scrollBy({ left: offset - (strip.clientWidth - tab.offsetWidth) / 2,
        behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }, [current, groups]);

  useEffect(() => () => slide.current?.cancel(), []);

  useEffect(() => {
    let alive = true;
    void import('../../data/emojiSet').then((m) => alive && setGroups(m.EMOJI_GROUPS));
    return () => {
      alive = false;
    };
  }, []);

  const ids: (EmojiGroupId | 'recent')[] = [...(recent.length > 0 ? (['recent'] as const) : []), ...(groups?.map((g) => g.id) ?? [])];

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: EmojiGroupId | 'recent') => {
    const box = scroller.current;
    const target = section(id);
    if (!box || !target) return;
    // Сразу ставим список на нужный заголовок. Анимируем только содержимое
    // категории, чтобы прокрутка через промежуточные разделы не меняла вкладку.
    slide.current?.cancel();
    box.scrollTo({ top: target.offsetTop, behavior: 'instant' });
    setCurrent(id);
    if (id !== current && !reducedMotion()) {
      const dx = ids.indexOf(id) > ids.indexOf(current) ? 24 : -24;
      slide.current = target.animate(
        [{ translate: `${dx}px 0`, opacity: .65 }, { translate: '0 0', opacity: 1 }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    let found: EmojiGroupId | 'recent' | null = null;
    for (const id of ids) {
      const el = section(id);
      if (el && el.offsetTop <= box.scrollTop + 1) found = id;
    }
    if (found && found !== current) setCurrent(found);
  };

  useLayoutEffect(() => {
    if (groups && scroller.current) scroller.current.scrollTop = 0;
  }, [groups]);

  const pick = (emoji: string) => {
    onPick(emoji);
    writeRecent([emoji, ...readRecent().filter((e) => e !== emoji)].slice(0, RECENT_MAX));
  };

  const sections: { id: EmojiGroupId | 'recent'; emojis: string[] }[] = [...(recent.length > 0 ? [{ id: 'recent' as const, emojis: recent }] : []), ...(groups ?? [])];

  return (
    <div className="emoji-panel" data-no-swipe role="group" aria-label="Эмодзи">
      <div ref={tabs} className="emoji-panel__tabs" role="tablist" aria-label="Категории эмодзи">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={current === id}
            aria-label={GROUPS[id].title}
            className={`emoji-panel__tab${current === id ? ' emoji-panel__tab--on' : ''}`}
            onClick={() => go(id)}
          >
            {GROUPS[id].tab}
          </button>
        ))}
      </div>
      <div
        ref={scroller}
        className="emoji-panel__scroll"
        onScroll={onScroll}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) {
            swipe.current = undefined;
            return;
          }
          moved.current = false;
          swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, index: ids.indexOf(current) };
        }}
        onPointerMove={(e) => {
          const start = swipe.current;
          if (!start || start.id !== e.pointerId || start.horizontal !== undefined) return;
          const dx = Math.abs(e.clientX - start.x);
          const dy = Math.abs(e.clientY - start.y);
          if (Math.max(dx, dy) < 10) return;
          moved.current = true;
          start.horizontal = dx > dy * 1.5;
        }}
        onPointerCancel={() => { swipe.current = undefined; }}
        onPointerUp={(e) => {
          const start = swipe.current;
          if (!start || start.id !== e.pointerId) return;
          swipe.current = undefined;
          const dx = e.clientX - start.x;
          if (start.horizontal === false || Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(e.clientY - start.y) * 1.5) return;
          moved.current = true;
          const next = ids[start.index + (dx < 0 ? 1 : -1)];
          if (next) go(next);
        }}
        onClickCapture={(e) => {
          if (moved.current && e.detail) e.stopPropagation();
        }}
      >
        {sections.map(({ id, emojis }) => (
          <section key={id} className="emoji-panel__group" data-group={id} aria-label={GROUPS[id].title}>
            <h3 className="emoji-panel__title">{GROUPS[id].title}</h3>
            <EmojiGrid emojis={emojis} active={current === id} onPick={pick} />
          </section>
        ))}
      </div>
    </div>
  );
}
