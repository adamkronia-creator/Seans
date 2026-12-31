import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { watchPickerSearch } from './pickerSearch';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import { stickerPacks, stickers, stickerByValue, type InlineSticker, type StickerPackId } from '../../data/stickers';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { SearchField } from '../SearchField/SearchField';
import { usePickerGesture } from './usePickerGesture';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { customEmoji, emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import Smile from '../../assets/icons/solar/smile-circle.svg?react';
import Flag from '../../assets/icons/solar/flag.svg?react';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import { StickerArt } from './StickerArt';
import { PackManager, type PackDetail } from './PackManager';
import Heart from '../../assets/icons/solar/heart.svg?react';
import { StickerButton, StickerPreview } from './StickerButton';
import './EmojiPanel.css';

type GroupId = EmojiGroupId | EmojiPackId | 'recent' | 'favorites' | `sticker-${StickerPackId}`;
interface Section {
  id: GroupId;
  title: string;
  tab: ReactNode;
  emojis?: string[];
  large?: InlineSticker[];
}

function CategoryIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  );
}

const GROUPS: Record<EmojiGroupId, { tab: ReactNode; title: string }> = {
  smileys: { tab: <Smile />, title: 'Смайлики и эмоции' },
  people: {
    title: 'Люди и жесты',
    tab: <CategoryIcon>
      <path d="M7.5 13V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5.5a1.5 1.5 0 0 1 3 0V11 7a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-12.6 4.2L3 13.5c-1.3-2 1-3.8 2.5-2.4L7.5 13Z" />
    </CategoryIcon>,
  },
  animals: {
    title: 'Животные и природа',
    tab: <CategoryIcon>
      <path d="M4 10Q3 6 4 3l5 3q3-1 6 0l5-3q1 3 0 7c5 14-21 14-16 0ZM2 13h3m-3 4 3-1m14-3h3m-3 3 3 1M9 11v1m6-1v1m-4 3 1 1 1-1" />
    </CategoryIcon>,
  },
  food: {
    title: 'Еда и напитки',
    tab: <CategoryIcon>
      <path d="M12 8c-5-3-10 0-8 7 1.5 5 3.5 8 8 6 4.5 2 6.5-1 8-6 2-7-3-10-8-7ZM12 8c0-3-1-4-2-5m3 3q0-4 5-4-1 4-5 4Z" />
    </CategoryIcon>,
  },
  travel: {
    title: 'Путешествия и места',
    tab: <CategoryIcon>
      <path d="m3 11 2.5-6a2 2 0 0 1 2-1h9a2 2 0 0 1 2 1l2.5 6M2 9l2 1h16l2-1M3 17h18v2a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-2H7v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8m18 0v6M6 13.5h2m8 0h2" />
    </CategoryIcon>,
  },
  activities: {
    title: 'Занятия и спорт',
    tab: <CategoryIcon>
      <circle cx="12" cy="12" r="9.5" /><path d="M6 5q6 7 0 14M18 5q-6 7 0 14" />
    </CategoryIcon>,
  },
  objects: {
    title: 'Предметы',
    tab: <CategoryIcon>
      <path d="M9 17c0-4-4-4-4-8a7 7 0 1 1 14 0c0 4-4 4-4 8H9Zm0 0v2a3 3 0 0 0 6 0v-2m-3 0v-6l-2-2m2 2 2-2" />
    </CategoryIcon>,
  },
  symbols: {
    title: 'Символы',
    tab: <CategoryIcon>
      <rect x="3" y="3" width="7" height="7" rx="2" /><circle cx="17.5" cy="6.5" r="3.5" />
      <path d="M3 21h7l-3.5-7zM14 17.5h7M17.5 14v7" />
    </CategoryIcon>,
  },
  flags: { tab: <Flag />, title: 'Флаги' },
};

const system = EMOJI_GROUPS.map(group => ({ ...group, ...GROUPS[group.id] }));

function reveal(strip: HTMLElement, item: HTMLElement) {
  const offset = item.getBoundingClientRect().left - strip.getBoundingClientRect().left;
  if (offset < 0 || offset + item.offsetWidth > strip.clientWidth) {
    strip.scrollBy({ left: offset - (strip.clientWidth - item.offsetWidth) / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
}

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
  onPick: (emoji: string) => boolean | void;
  withStickers?: boolean;
  onClose?: () => void;
  keyboardNavigation?: boolean;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
interface GridProps extends EmojiPanelProps {
  setPreview: (item: InlineSticker) => void;
}

function EmojiGrid({ emojis = [], large, active, onPick, setPreview, keyboardNavigation }: GridProps & {
  emojis?: string[];
  large?: InlineSticker[];
  active: boolean;
}) {
  const columns = large ? 4 : 8;
  const rows = Math.ceil((large ?? emojis).length / columns);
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
      case 'ArrowDown': next = Math.min(last, index + columns); break;
      case 'ArrowUp': next = index - columns; break;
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
    <div ref={grid} className={large ? 'sticker-grid' : 'emoji-panel__grid'} onKeyDown={keyboardNavigation ? navigate : undefined}
      style={large ? { aspectRatio: `${columns} / ${rows}` } : { height: `calc(${rows} * var(--picker-cell))` }}>
      {(near || active) && (large ? large.map((item, index) => (
        <StickerButton key={item.id} item={item} setPreview={setPreview} onPick={() => onPick(item.value)}
          tabIndex={keyboardNavigation ? (active && index === cursor ? 0 : -1) : undefined}
          onFocus={keyboardNavigation ? () => setCursor(index) : undefined} />
      )) : emojis.map((emoji, index) => {
        const item = customEmoji.get(emoji);
        return (
          <button key={emoji} type="button" className="emoji-panel__item" onClick={() => onPick(emoji)}
            tabIndex={keyboardNavigation ? (active && index === cursor ? 0 : -1) : undefined}
            onFocus={keyboardNavigation ? () => setCursor(index) : undefined}>
            {item ? <StickerArt item={item} label={item.pack + ' · ' + item.title} /> : emoji}
          </button>
        );
      }))}
    </div>
  );
}

function EmojiList({ query, clear, children, ...gridProps }: GridProps & {
  query: string;
  clear: () => void;
  children: ReactNode;
}) {
  const { keyboardNavigation, withStickers } = gridProps;
  const { emoji, sticker, recent: used, favorites } = usePacks();
  const uid = useId();
  // Недавние читаются при открытии панели: пока она открыта, плитки под пальцем не прыгают
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [history, setHistory] = useState(used);
  const packs = withStickers ? sticker.map(id => ({ id, ...stickerPacks[id] })) : [];
  const installed = packs.flatMap(pack => pack.items);
  const starred = withStickers ? favorites.map(id => stickers.get(id)!) : [];
  const recentStickers = history.map(id => stickers.get(id)!).filter(item => installed.includes(item));
  const hasRecent = !!(recent.length || recentStickers.length);
  const first = hasRecent ? 'recent' : starred.length ? 'favorites' : 'smileys';
  const [current, setCurrent] = useState<GroupId>(first);
  const scroller = useRef<HTMLDivElement>(null);
  const pending = useRef<GroupId>();
  const slide = useRef<Animation>();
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
    const capsule = tab.closest<HTMLElement>('.emoji-panel__categories');
    if (capsule) reveal(capsule, tab);
    reveal(strip, capsule ?? tab);
  }, [current, emoji, sticker, favorites]);

  useEffect(() => () => slide.current?.cancel(), []);

  const shortcuts: Section[] = [
    { id: 'recent', title: 'Недавние', tab: <Clock />, emojis: recent, large: recentStickers },
    ...(starred.length ? [{ id: 'favorites' as const, title: 'Избранные стикеры', tab: <Heart />, large: starred }] : []),
  ];
  const bundles: Section[] = [
    ...emoji.map(id => ({ id, ...emojiPacks[id], tab: <StickerArt item={emojiPacks[id].items[0]} /> })),
    ...packs.map(pack => ({
      id: `sticker-${pack.id}` as const, title: pack.title + ' · стикеры', large: pack.items,
      tab: <StickerArt item={pack.items[0]} />,
    })),
  ];
  const categories: Section[] = [...shortcuts, ...system, ...bundles];
  const sections = hasRecent ? categories : categories.slice(1);
  const ids = categories.map(section => section.id);

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: GroupId) => {
    if (id === 'recent') {
      setHistory(used);
      const updated = readRecent();
      if (updated.length && updated.join() !== recent.join()) setRecent(updated);
    }
    if (query) {
      pending.current = id;
      clear();
      return;
    }
    const box = scroller.current;
    if (id === 'recent' && !hasRecent) {
      box?.scrollTo({ top: 0 });
      return;
    }
    const target = section(id);
    if (!box || !target) return;
    // Сразу ставим список на нужный заголовок. Анимируем только содержимое
    // категории, чтобы прокрутка через промежуточные разделы не меняла вкладку.
    slide.current?.cancel();
    box.scrollTo({ top: id === 'recent' ? 0 : target.offsetTop, behavior: 'instant' });
    setCurrent(id);
    if (id !== current && !reducedMotion()) {
      const dx = ids.indexOf(id) > ids.indexOf(current) ? 24 : -24;
      slide.current = target.animate(
        [{ translate: `${dx}px 0`, opacity: .65 }, { translate: '0 0', opacity: 1 }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  };

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    if (query) return;
    if (pending.current) go(pending.current);
    else setCurrent(first);
    pending.current = undefined;
  }, [query]);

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
    if (next === 0 && !hasRecent) next = event.key === 'ArrowLeft' ? ids.length - 1 : 1;
    go(ids[next]);
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({ preventScroll: true });
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box || query) return;
    let found: GroupId = sections[0].id;
    for (const { id } of sections) {
      const el = section(id);
      if (el && el.offsetTop <= box.scrollTop + 1) found = id;
    }
    if (found && found !== current) setCurrent(found);
  };

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    setCurrent(first);
  }, [emoji, sticker, recent, history, withStickers]);

  const renderTab = ({ id, title, tab }: Section) => (
    <button
      key={id}
      type="button"
      role="tab"
      id={keyboardNavigation ? `${uid}-tab-${id}` : undefined}
      aria-controls={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
      tabIndex={keyboardNavigation ? (current === id ? 0 : -1) : undefined}
      onKeyDown={keyboardNavigation ? e => navigateTab(e, ids.indexOf(id)) : undefined}
      aria-selected={current === id}
      aria-label={title}
      title={title}
      className={`emoji-panel__tab${current === id ? ' emoji-panel__tab--on' : ''}`}
      onClick={() => go(id)}
    >
      {tab}
    </button>
  );

  return (
    <>
      <div ref={tabs} className="emoji-panel__tabs" role="tablist" aria-label={withStickers ? 'Категории эмодзи и стикеров' : 'Категории эмодзи'}>
        {shortcuts.map(renderTab)}
        <div className="emoji-panel__categories" role="presentation">
          {system.map(renderTab)}
        </div>
        {bundles.map(renderTab)}
      </div>
      <div ref={scroller} className="emoji-panel__scroll" onScroll={onScroll}>
        {query ? <EmojiSearch query={query} available={[...new Set([...starred, ...installed])]} {...gridProps} /> :
          sections.map(({ id, title, emojis, large }) => (
            <section key={id} className="emoji-panel__group" data-group={id} aria-label={title}
              id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
              role={keyboardNavigation ? 'tabpanel' : undefined}
              aria-labelledby={keyboardNavigation ? `${uid}-tab-${id}` : undefined}>
              <h3 className="emoji-panel__title">{title}</h3>
              {!!emojis?.length && <EmojiGrid emojis={emojis} active={current === id} {...gridProps} />}
              {!!large?.length && <EmojiGrid large={large} active={current === id} {...gridProps} />}
            </section>
          ))}
        {children}
      </div>
    </>
  );
}

function EmojiSearch({ query, available, ...gridProps }: GridProps & { query: string; available: InlineSticker[] }) {
  const [index, setIndex] = useState<Record<string, string>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void import('../../data/emojiKeywords.json').then(m => setIndex(m.default), () => setFailed(true));
  }, []);
  const { emoji: installed } = usePacks();
  const words = query.split(/\s+/);
  const items = Object.entries(index ?? {}).filter(([emoji, keywords]) =>
      emoji.includes(query) || words.every(word => keywords.replace(/ё/g, 'е').includes(word))).map(([emoji]) => emoji);
  for (const id of installed) {
    for (const value of emojiPacks[id].emojis) {
      const item = customEmoji.get(value)!;
      const keywords = [item.pack, item.title, item.keywords].join(' ').toLowerCase().replace(/ё/g, 'е');
      if (value.includes(query) || words.every(word => keywords.includes(word))) items.push(value);
    }
  }
  const large = available.filter(item => {
    const value = item.value;
    const keywords = [customEmoji.get(value)?.pack, item.title, 'стикеры'].join(' ').toLowerCase().replace(/ё/g, 'е');
    return value.includes(query) || words.every(word => keywords.includes(word));
  });
  return (
    <div key={query}>
      <h3 className="emoji-panel__title" role="status">{failed ? 'Не удалось загрузить поиск'
        : !index ? 'Загрузка…' : items.length || large.length ? 'Результаты поиска' : 'Ничего не найдено'}</h3>
      {!!items.length && <EmojiGrid emojis={items} active {...gridProps} />}
      {!!large.length && <EmojiGrid large={large} active {...gridProps} />}
    </div>
  );
}

export function EmojiPanel({ onPick, keyboardNavigation = true, withStickers, onClose }: EmojiPanelProps) {
  const { recent } = usePacks();
  const [manager, setManager] = useState(false);
  const [detail, setDetail] = useState<PackDetail>();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<InlineSticker>();
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const query = search.trim().toLowerCase().replace(/ё/g, 'е');
  const searching = focused || !!search;
  const nested = !!preview || manager || searching;
  useLayoutEffect(() => focused && input.current ? watchPickerSearch(input.current) : undefined, [focused]);

  const clear = () => {
    input.current?.blur();
    setSearch('');
    setFocused(false);
  };
  const back = () => {
    if (preview) setPreview(undefined);
    else if (detail) setDetail(undefined);
    else if (manager) setManager(false);
    else if (searching) clear();
    else onClose?.();
  };
  useBackHandler(nested, back);
  const latest = useRef(back);
  useLayoutEffect(() => { latest.current = back; });
  useEffect(() => nested ? guardBack(() => latest.current()) : undefined, [nested, !!preview, manager, detail]);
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
    input.current?.blur();
    if (onPick(emoji) === false) return setNotice(true);
    setNotice(false);
    const sticker = stickerByValue.get(emoji);
    if (sticker) {
      updatePacks({ recent: [sticker.id, ...recent.filter(id => id !== sticker.id)].slice(0, 16) });
      setPreview(undefined);
    } else {
      writeRecent([emoji, ...readRecent().filter(e => e !== emoji)].slice(0, RECENT_MAX));
    }
  };
  const gestures = usePickerGesture();
  const manage = () => {
    input.current?.blur();
    setManager(true);
  };
  const placeholder = withStickers ? 'Поиск эмодзи и стикеров' : 'Поиск эмодзи';
  const searchRow = (
    <div className="emoji-panel__search">
      <SearchField inline inputRef={input} value={search} onChange={setSearch} placeholder={placeholder}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onDismiss={searching ? clear : undefined}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); }
        }} />
    </div>
  );
  return (
    <div className="emoji-panel" data-no-swipe data-swipe-lock role="group" aria-label="Эмодзи и наборы">
      <div className="picker-wallpaper" aria-hidden />
      <div className="emoji-panel__content" {...gestures} {...(preview ? { inert: '' } : {})}
        onMouseDown={event => {
          // Иначе blur опустит панель под клавиатуру между mousedown и click.
          if (focused && (event.target as Element).closest('button')) event.preventDefault();
        }}>
        <EmojiList query={query} clear={clear} onPick={pick} keyboardNavigation={keyboardNavigation}
          withStickers={withStickers} setPreview={item => { input.current?.blur(); setPreview(item); }}>{searchRow}</EmojiList>
        <button type="button" className="pack-icon emoji-panel__settings" aria-haspopup="dialog"
          aria-label={withStickers ? 'Настроить эмодзи и стикеры' : 'Настроить эмодзи'} onClick={manage}><Settings /></button>
        {onClose && <button type="button" className="pack-link" onClick={onClose}>Готово</button>}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
      </div>
      {preview && <StickerPreview preview={preview} close={back} pick={() => pick(preview.value)} />}
      {manager && <PackManager withStickers={withStickers} back={back} detail={detail} open={setDetail} />}
    </div>
  );
}
