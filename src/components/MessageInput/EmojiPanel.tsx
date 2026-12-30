import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { watchPickerSearch } from './pickerSearch';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { emojiPacks, usePacks, type EmojiPackId } from '../../data/emojiPacks';
import type { Sticker } from '../../data/stickers';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import Search from '../../assets/icons/solar/magnifier.svg?react';
import Settings from '../../assets/icons/solar/settings.svg?react';
import Back from '../../assets/icons/solar/arrow-left.svg?react';
import Close from '../../assets/icons/solar/close.svg?react';
import { PackManager } from './PackManager';
import { StickerPanel } from './StickerPanel';
import './EmojiPanel.css';

type GroupId = EmojiGroupId | EmojiPackId | 'recent';

/** Категории панели: знак на вкладке и название (для подписи раздела и экранных программ) */
const GROUPS: Record<GroupId, { tab: string; title: string }> = {
  ...emojiPacks,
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
const COLUMNS = 8;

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
  onPick: (emoji: string) => boolean | void;
  onSticker?: (id: string) => boolean;
  onClose?: () => void;
  keyboardNavigation?: boolean;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
function EmojiGrid({ emojis, active, onPick, keyboardNavigation }: EmojiPanelProps & {
  emojis: string[];
  active: boolean;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [cursor, setCursor] = useState(0);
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
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = event.currentTarget.children;
    const index = Array.prototype.indexOf.call(buttons, event.target);
    if (index < 0) return;
    const last = buttons.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break;
      case 'ArrowRight': next = Math.min(last, index + 1); break;
      case 'ArrowDown': next = Math.min(last, index + COLUMNS); break;
      case 'ArrowUp': next = index - COLUMNS; break;
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      default: return;
    }
    event.preventDefault();
    if (next < 0) {
      event.currentTarget.closest('.emoji-panel')?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    } else {
      (buttons[next] as HTMLButtonElement).focus();
    }
  };
  return (
    <div ref={grid} className="emoji-panel__grid" onKeyDown={keyboardNavigation ? navigate : undefined}
      style={{ height: `calc(${Math.ceil(emojis.length / COLUMNS)} * var(--size-touch))` }}>
      {(near || active) && emojis.map((emoji, index) => (
        <button key={emoji} type="button" className="emoji-panel__item" onClick={() => onPick(emoji)}
          tabIndex={keyboardNavigation ? (active && index === cursor ? 0 : -1) : undefined}
          onFocus={keyboardNavigation ? () => setCursor(index) : undefined}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

/**
 * Панель эмодзи как в Telegram: сверху вкладки категорий, ниже все категории подряд с заголовками.
 * Нажатие на вкладку прокручивает к категории, прокрутка подсвечивает вкладку текущей. «Недавние» запоминаются на устройстве.
 */
function EmojiList({ onPick, keyboardNavigation }: EmojiPanelProps) {
  const { emoji } = usePacks();
  const uid = useId();
  // Недавние читаются при открытии панели: пока она открыта, плитки под пальцем не прыгают
  const [recent] = useState<string[]>(readRecent);
  const [current, setCurrent] = useState<GroupId>(recent.length > 0 ? 'recent' : emoji[0] ?? 'smileys');
  const scroller = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number; index: number; horizontal?: boolean }>();
  const slide = useRef<Animation>();
  const moved = useRef(false);
  const tabs = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!keyboardNavigation) return;
    const strip = tabs.current;
    if (strip?.closest('.composer-wrap')?.querySelector('.composer__emoji:focus-visible')) {
      strip.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    }
  }, [keyboardNavigation]);

  useLayoutEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + tab.offsetWidth > strip.clientWidth) {
      strip.scrollBy({ left: offset - (strip.clientWidth - tab.offsetWidth) / 2,
        behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }, [current, emoji]);

  useEffect(() => () => slide.current?.cancel(), []);

  const sections: { id: GroupId; emojis: string[] }[] = [
    ...(recent.length ? [{ id: 'recent' as const, emojis: recent }] : []),
    ...emoji.map(id => ({ id, emojis: emojiPacks[id].emojis })),
    ...EMOJI_GROUPS,
  ];
  const ids = sections.map(section => section.id);

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: GroupId) => {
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

  const navigateTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + ids.length - 1) % ids.length; break;
      case 'ArrowRight': next = (index + 1) % ids.length; break;
      case 'Home': next = 0; break;
      case 'End': next = ids.length - 1; break;
      case 'ArrowDown':
        event.preventDefault();
        section(ids[index])?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
        return;
      default: return;
    }
    event.preventDefault();
    go(ids[next]);
    (tabs.current?.children[next] as HTMLButtonElement)?.focus({ preventScroll: true });
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    let found: GroupId | null = null;
    for (const id of ids) {
      const el = section(id);
      if (el && el.offsetTop <= box.scrollTop + 1) found = id;
    }
    if (found && found !== current) setCurrent(found);
  };

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    setCurrent(recent.length ? 'recent' : emoji[0] ?? 'smileys');
  }, [emoji, recent]);

  return (
    <>
      <div ref={tabs} className="emoji-panel__tabs" role="tablist" aria-label="Категории эмодзи">
        {ids.map((id, index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={keyboardNavigation ? `${uid}-tab-${id}` : undefined}
            aria-controls={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
            tabIndex={keyboardNavigation ? (current === id ? 0 : -1) : undefined}
            onKeyDown={keyboardNavigation ? e => navigateTab(e, index) : undefined}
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
          <section key={id} className="emoji-panel__group" data-group={id} aria-label={GROUPS[id].title}
            id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
            role={keyboardNavigation ? 'tabpanel' : undefined}
            aria-labelledby={keyboardNavigation ? `${uid}-tab-${id}` : undefined}>
            <h3 className="emoji-panel__title">{GROUPS[id].title}</h3>
            <EmojiGrid emojis={emojis} active={current === id} onPick={onPick} keyboardNavigation={keyboardNavigation} />
          </section>
        ))}
      </div>
    </>
  );
}

function EmojiSearch({ query, onPick, keyboardNavigation }: EmojiPanelProps & { query: string }) {
  const [index, setIndex] = useState<Record<string, string>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void import('../../data/emojiKeywords.json').then(m => setIndex(m.default), () => setFailed(true));
  }, []);
  const words = query.split(/\s+/);
  const items = !query ? ['😊', '❤️', '👍', '🥰', '🔥', '🌿', '🌞', '🙌', '✨', '🥹', '🤔', '🙏', '🫶', '🎉', '💡', '✅']
    : Object.entries(index ?? {}).filter(([emoji, keywords]) =>
      emoji.includes(query) || words.every(word => keywords.replace(/ё/g, 'е').includes(word))).map(([emoji]) => emoji);
  return (
    <div className="emoji-panel__scroll" key={query}>
      <h3 className="emoji-panel__title" role="status">{!query ? 'Популярные' : failed ? 'Не удалось загрузить поиск'
        : !index ? 'Загрузка…' : items.length ? 'Результаты поиска' : 'Эмодзи не найдены'}</h3>
      <EmojiGrid emojis={items} active onPick={onPick} keyboardNavigation={keyboardNavigation} />
    </div>
  );
}

export function EmojiPanel({ onPick, keyboardNavigation = true, onSticker, onClose }: EmojiPanelProps) {
  const [stickers, setStickers] = useState(false);
  const [manager, setManager] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [preview, setPreview] = useState<Sticker>();
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => input.current ? watchPickerSearch(input.current) : undefined, [search !== null, !!preview]);
  const sticker = stickers && !!onSticker;
  const query = search === null ? null : search.trim().toLowerCase().replace(/ё/g, 'е');
  const nested = !!preview || manager || search !== null;
  const back = () => {
    if (preview) setPreview(undefined);
    else if (manager) setManager(false);
    else if (search !== null) setSearch(null);
    else onClose?.();
  };
  useBackHandler(nested, back);
  const latest = useRef(back);
  useLayoutEffect(() => { latest.current = back; });
  useEffect(() => nested ? guardBack(() => latest.current()) : undefined, [nested, !!preview, manager]);
  useEffect(() => {
    if (!nested && !onClose) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [nested, onClose]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(false), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const pick = (emoji: string) => {
    if (onPick(emoji) === false) return setNotice(true);
    setNotice(false);
    writeRecent([emoji, ...readRecent().filter(e => e !== emoji)].slice(0, RECENT_MAX));
  };
  const change = (next: boolean) => {
    setStickers(next);
    setSearch(null);
    setPreview(undefined);
    setNotice(false);
  };
  const manage = () => { setManager(true); setSearch(null); };
  return (
    <div className="emoji-panel" data-no-swipe data-swipe-lock role="group" aria-label="Эмодзи">
      {manager ? <PackManager sticker={sticker} back={back} /> : <>
        {search !== null && !preview && <div className="pack-head">
          <button type="button" className="pack-icon" aria-label="Закрыть поиск" onClick={back}><Back /></button>
          <input ref={input} value={search} type="search" autoFocus autoComplete="off" spellCheck={false}
            aria-label={sticker ? 'Поиск стикеров' : 'Поиск эмодзи'} placeholder={sticker ? 'Поиск стикеров' : 'Поиск эмодзи'}
            onChange={event => setSearch(event.currentTarget.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
          {search && <button type="button" className="pack-icon" aria-label="Очистить поиск"
            onClick={() => { setSearch(''); input.current?.focus(); }}><Close /></button>}
        </div>}
        {sticker
          ? <StickerPanel send={onSticker} query={query} manage={manage} preview={preview} setPreview={setPreview} />
          : query !== null
            ? <EmojiSearch query={query} onPick={pick} keyboardNavigation={keyboardNavigation} />
            : <EmojiList onPick={pick} keyboardNavigation={keyboardNavigation} />}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
        {!preview && <div className="pack-bar">
          <button type="button" className="pack-icon" aria-label={sticker ? 'Поиск стикеров' : 'Поиск эмодзи'}
            aria-pressed={search !== null} onClick={() => setSearch(search === null ? '' : null)}><Search /></button>
          {onSticker ? <>
            <div className="pack-switch" data-stickers={sticker || undefined}>
              <button type="button" aria-pressed={!sticker} onClick={() => change(false)}>Эмодзи</button>
              <button type="button" aria-pressed={sticker} onClick={() => change(true)}>Стикеры</button>
            </div>
            <button type="button" className="pack-icon" aria-label={sticker ? 'Настроить стикеры' : 'Настроить эмодзи'}
              onClick={manage}><Settings /></button>
          </> : <>
            <button type="button" className="pack-link" onClick={manage}><Settings /> Наборы эмодзи</button>
            {onClose && <button type="button" className="pack-link" onClick={onClose}>Готово</button>}
          </>}
        </div>}
      </>}
    </div>
  );
}
