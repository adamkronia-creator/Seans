import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { normalizeSearch, searchTerms, watchPickerSearch } from './pickerSearch';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { updatePacks, usePacks } from '../../data/emojiPacks';
import { stickers, stickerByValue, type InlineSticker } from '../../data/stickers';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { SearchField } from '../SearchField/SearchField';
import { usePickerGesture } from './usePickerGesture';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { customEmoji, emojiByStickerId, emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import Smile from '../../assets/icons/solar/smile-circle.svg?react';
import Flag from '../../assets/icons/solar/flag.svg?react';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import { StickerArt } from './StickerArt';
import { PackManager } from './PackManager';
import Heart from '../../assets/icons/solar/heart.svg?react';
import { StickerButton, StickerPreview } from './StickerButton';
import './EmojiPanel.css';

type GroupId = EmojiGroupId | EmojiPackId | 'recent' | 'favorites';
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
  onErase?: (forward?: boolean) => void;
  withStickers?: boolean;
  onClose?: () => void;
  keyboardNavigation?: boolean;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
interface GridProps extends EmojiPanelProps {
  setPreview: (item: InlineSticker, origin: HTMLButtonElement) => void;
}

// Высота каждой категории остаётся постоянной. В длинных разделах и в
// результатах поиска держим только видимые строки и запас до/после них.
const WINDOW_ROWS = 12;
const BUFFER_ROWS = 2;

function EmojiGrid({ emojis = [], large, active, onPick, setPreview, keyboardNavigation, search, withStickers }: GridProps & {
  emojis?: string[];
  large?: InlineSticker[];
  active: boolean;
  search?: string;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [firstRow, setFirstRow] = useState(0);
  const nextFocus = useRef<number>();
  const columns = large ? 4 : 8;
  const count = (large ?? emojis).length;
  const rows = Math.ceil(count / columns);
  const windowRows = large ? WINDOW_ROWS * 2 : WINDOW_ROWS;
  const maxRow = Math.max(0, rows - windowRows);
  const first = Math.min(maxRow, firstRow) * columns;
  const last = Math.min(first + windowRows * columns, count);
  const visible = active || near;
  useEffect(() => {
    const node = grid.current;
    if (!node || search) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: node.closest('.emoji-panel__scroll'),
      rootMargin: '120px 0px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [!!search]);

  useLayoutEffect(() => {
    if (!search) return;
    setCursor(0);
    setFirstRow(0);
  }, [search]);

  useLayoutEffect(() => {
    const node = grid.current;
    const scroller = node?.closest<HTMLElement>('.emoji-panel__scroll');
    if (!node || !scroller || !visible || !maxRow) return;
    const update = () => {
      const rowHeight = node.offsetHeight / rows;
      if (!rowHeight) return;
      const offset = scroller.getBoundingClientRect().top - node.getBoundingClientRect().top;
      setFirstRow(Math.min(maxRow, Math.max(0, Math.floor(offset / rowHeight) - BUFFER_ROWS)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    scroller.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', update);
    };
  }, [visible, maxRow, rows]);

  useLayoutEffect(() => {
    if (nextFocus.current === undefined) return;
    const target = grid.current?.children[nextFocus.current - first] as HTMLButtonElement | undefined;
    nextFocus.current = undefined;
    target?.focus();
  }, [first]);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = event.currentTarget.children;
    const offset = Array.prototype.indexOf.call(buttons, event.target);
    if (offset < 0) return;
    const index = first + offset;
    const end = count - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break;
      case 'ArrowRight': next = Math.min(end, index + 1); break;
      case 'ArrowDown': next = Math.min(end, index + columns); break;
      case 'ArrowUp': next = index - columns; break;
      case 'Home': next = 0; break;
      case 'End': next = end; break;
      default: return;
    }
    event.preventDefault();
    if (next < 0) {
      event.currentTarget.closest('.emoji-panel')?.querySelector<HTMLElement>(
        search ? '.search-field__input' : '[aria-selected="true"]')?.focus();
    } else if (next < first || next >= last) {
      nextFocus.current = next;
      setFirstRow(Math.min(maxRow, Math.max(0, Math.floor(next / columns) - BUFFER_ROWS)));
    } else {
      (buttons[next - first] as HTMLButtonElement).focus();
    }
  };
  const entry = cursor >= first && cursor < last ? cursor : first;
  const cell = large ? 'var(--sticker-cell)' : 'var(--picker-cell)';
  return (
    <div ref={grid} className={large ? 'sticker-grid' : 'emoji-panel__grid'} onKeyDown={keyboardNavigation ? navigate : undefined}
      style={{ height: `calc(${rows} * ${cell})`, paddingTop: `calc(${first / columns} * ${cell})` }}>
      {visible && (large ? large.slice(first, last).map((item, offset) => (
        <StickerButton key={item.id} item={item} setPreview={setPreview} onPick={() => onPick(item.value)}
          tabIndex={keyboardNavigation ? (active && first + offset === entry ? 0 : -1) : undefined}
          onFocus={keyboardNavigation ? () => setCursor(first + offset) : undefined} />
      )) : emojis.slice(first, last).map((emoji, offset) => {
        const index = first + offset;
        const item = customEmoji.get(emoji);
        const sticker = withStickers && item && stickers.get(item.id);
        const label = item && item.pack + ' · ' + item.title;
        const props = {
          onPick: () => onPick(emoji),
          tabIndex: keyboardNavigation ? (active && index === entry ? 0 : -1) : undefined,
          onFocus: keyboardNavigation ? () => setCursor(index) : undefined,
        };
        if (sticker) {
          return <StickerButton key={emoji} item={sticker} emojiLabel={label} setPreview={setPreview} {...props} />;
        }
        return (
          <button key={emoji} type="button" className="emoji-panel__item" onClick={props.onPick}
            tabIndex={props.tabIndex} onFocus={props.onFocus}>
            {item ? <StickerArt item={item} label={label} /> : emoji}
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
  const { emoji, recent: used, favorites } = usePacks();
  const uid = useId();
  // Недавние читаются при открытии панели: пока она открыта, плитки под пальцем не прыгают
  const [recentValues, setRecentValues] = useState<string[]>(readRecent);
  const [showEmpty, setShowEmpty] = useState(false);
  const [history, setHistory] = useState(used);
  const recent = useMemo(() => {
    const values = new Set(recentValues);
    if (withStickers) {
      for (const id of history) {
        const value = emojiByStickerId.get(id);
        if (value) values.add(value);
      }
    }
    return [...values].filter(value =>
      !customEmoji.has(value) || emoji.some(id => emojiPacks[id].emojis.includes(value))).slice(0, RECENT_MAX);
  }, [recentValues, emoji, history, withStickers]);
  // Личные закладки доступны даже для прежних наборов. Повторно выводить
  // их в поиске и недавних рядом с тем же эмодзи не нужно.
  const starred = withStickers ? favorites.map(id => stickers.get(id)!) : [];
  const extra = starred.filter(item => !emojiByStickerId.has(item.id));
  const recentStickers = history.map(id => stickers.get(id)!).filter(item => extra.includes(item));
  const hasRecent = !!(recent.length || recentStickers.length);
  const first = hasRecent || showEmpty ? 'recent' : starred.length ? 'favorites' : 'smileys';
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
  }, [current, emoji, favorites]);

  useEffect(() => () => slide.current?.cancel(), []);

  const shortcuts: Section[] = [
    { id: 'recent', title: 'Недавние', tab: <Clock />, emojis: recent, large: recentStickers },
    ...(starred.length ? [{ id: 'favorites' as const, title: 'Избранные стикеры', tab: <Heart />, large: starred }] : []),
  ];
  const bundles: Section[] = emoji.map(id => ({
    id, ...emojiPacks[id], tab: <StickerArt item={emojiPacks[id].items[0]} />,
  }));
  const categories: Section[] = [...shortcuts, ...system, ...bundles];
  const sections = hasRecent || showEmpty ? categories : categories.slice(1);
  const ids = categories.map(section => section.id);

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const refresh = () => {
    setHistory(used);
    const updated = readRecent();
    if (updated.join() !== recentValues.join()) setRecentValues(updated);
  };
  const go = (id: GroupId) => {
    if (id === 'recent') {
      refresh();
      setShowEmpty(true);
    }
    if (query) {
      pending.current = id;
      clear();
      return;
    }
    const box = scroller.current;
    if (id === 'recent' && !hasRecent) {
      setCurrent('recent');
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
    else {
      refresh();
      setCurrent(first);
    }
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
    go(ids[next]);
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({ preventScroll: true });
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box || query) return;
    let found: GroupId = sections[0].id;
    const top = box.scrollTop + 1;
    for (const el of box.children) {
      if (!(el instanceof HTMLElement) || !el.dataset.group) continue;
      if (el.offsetTop > top) break;
      found = el.dataset.group as GroupId;
    }
    if (found !== current) setCurrent(found);
  };

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    setCurrent(first);
  }, [recent]);

  const renderTab = ({ id, title, tab }: Section) => (
    <button
      key={id}
      type="button"
      role="tab"
      id={keyboardNavigation ? `${uid}-tab-${id}` : undefined}
      aria-controls={keyboardNavigation && !query && (id !== 'recent' || hasRecent || showEmpty) ? `${uid}-panel-${id}` : undefined}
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
        <div className="emoji-panel__categories" role="presentation"
          style={{ '--other-tabs': shortcuts.length + bundles.length } as CSSProperties}>
          {system.map(renderTab)}
        </div>
        {bundles.map(renderTab)}
      </div>
      <div ref={scroller} className="emoji-panel__scroll" onScroll={onScroll}>
        {children}
        {query ? <EmojiSearch query={query} available={extra} {...gridProps} /> :
          sections.map(({ id, title, emojis, large }) => (
            <section key={id} className="emoji-panel__group" data-group={id} aria-label={title}
              id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
              role={keyboardNavigation ? 'tabpanel' : undefined}
              aria-labelledby={keyboardNavigation ? `${uid}-tab-${id}` : undefined}>
              <h3 className="emoji-panel__title">{title}</h3>
              {id === 'recent' && !hasRecent && <p className="emoji-panel__empty" role="status">Пока нет недавних эмодзи{withStickers && ' и стикеров'}</p>}
              {!!emojis?.length && <EmojiGrid emojis={emojis} active={current === id} {...gridProps} />}
              {!!large?.length && <EmojiGrid large={large} active={current === id} {...gridProps} />}
            </section>
          ))}
      </div>
    </>
  );
}

type IndexEntry = [string, string];
let dictionary: Promise<IndexEntry[]> | undefined;
function loadKeywords() {
  dictionary ??= import('../../data/emojiKeywords.json').then(m =>
    Object.entries(m.default).map(([emoji, keywords]): IndexEntry => [emoji, normalizeSearch(keywords)]));
  return dictionary;
}

function EmojiSearch({ query, available, ...gridProps }: GridProps & { query: string; available: InlineSticker[] }) {
  const [index, setIndex] = useState<IndexEntry[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void loadKeywords().then(setIndex, () => { dictionary = undefined; setFailed(true); });
  }, []);
  const { emoji: installed } = usePacks();
  const words = useMemo(() => searchTerms(query), [query]);
  const items = useMemo(() => {
    const matches = (value: string, keywords: string) => value.includes(query) ||
      (words.length > 0 && words.every(word => keywords.includes(word)));
    const found = (index ?? []).filter(([value, keywords]) => matches(value, keywords)).map(([value]) => value);
    for (const id of installed) {
      for (const value of emojiPacks[id].emojis) {
        const item = customEmoji.get(value)!;
        const kind = gridProps.withStickers && stickers.has(item.id) ? 'стикеры' : '';
        const keywords = normalizeSearch([item.pack, item.title, item.keywords, kind].join(' '));
        if (matches(value, keywords)) found.push(value);
      }
    }
    return found;
  }, [query, words, index, installed, gridProps.withStickers]);
  const large = available.filter(item => {
    const keywords = normalizeSearch([customEmoji.get(item.value)?.pack, item.title, 'стикеры'].join(' '));
    return item.value.includes(query) || (words.length > 0 && words.every(word => keywords.includes(word)));
  });
  return (
    <div className="emoji-panel__results">
      <h3 className="emoji-panel__title" role="status">{failed ? 'Не удалось загрузить поиск'
        : !index ? 'Загрузка…' : items.length || large.length ? 'Результаты поиска' : 'Ничего не найдено'}</h3>
      {!!items.length && <EmojiGrid search={query} emojis={items} active {...gridProps} />}
      {!!large.length && <EmojiGrid search={query} large={large} active {...gridProps} />}
    </div>
  );
}

export function EmojiPanel({ onPick, keyboardNavigation = true, withStickers, onErase, onClose }: EmojiPanelProps) {
  const { recent } = usePacks();
  const [manager, setManager] = useState(false);
  const [detail, setDetail] = useState<EmojiPackId>();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<InlineSticker>();
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (preview || !origin.current) return;
    const target = origin.current.isConnected ? origin.current :
      input.current?.closest('.emoji-panel')?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    origin.current = null;
    target?.focus({ preventScroll: true });
  }, [preview]);
  const query = normalizeSearch(search.trim());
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
  useEffect(() => {
    if (!onErase || manager || preview) return;
    const erase = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey ||
          event.shiftKey || (event.key !== 'Backspace' && event.key !== 'Delete')) return;
      const target = event.target;
      const panel = input.current?.closest('.emoji-panel');
      if (!panel || panel.closest('[inert]') || !(target instanceof HTMLElement) || target.closest('input, textarea, [contenteditable]') ||
          (target !== document.body && !panel.contains(target))) return;
      event.preventDefault();
      onErase(event.key === 'Delete');
    };
    document.addEventListener('keydown', erase);
    return () => document.removeEventListener('keydown', erase);
  }, [onErase, manager, preview]);
  const pick = (emoji: string) => {
    if (onPick(emoji) === false) return setNotice(true);
    setNotice(false);
    const sticker = stickerByValue.get(emoji);
    const value = sticker ? emojiByStickerId.get(sticker.id) : emoji;
    if (value) writeRecent([value, ...readRecent().filter(e => e !== value)].slice(0, RECENT_MAX));
    else if (sticker) updatePacks({ recent: [sticker.id, ...recent.filter(id => id !== sticker.id)].slice(0, 16) });
    if (sticker) setPreview(undefined);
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
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'ArrowDown') {
            const result = e.currentTarget.closest('.emoji-panel__content')?.querySelector<HTMLButtonElement>(
              '.emoji-panel__item, .sticker-grid button');
            if (result) {
              e.preventDefault();
              result.focus();
            }
          }
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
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
          withStickers={withStickers} setPreview={(item, button) => { origin.current = button; input.current?.blur(); setPreview(item); }}>{searchRow}</EmojiList>
        <button type="button" className="pack-icon emoji-panel__settings" aria-haspopup="dialog"
          aria-label={withStickers ? 'Настроить эмодзи и стикеры' : 'Настроить эмодзи'} onClick={manage}><Settings /></button>
        {onErase && <button type="button" className="pack-icon emoji-panel__erase"
          aria-label="Удалить символ" onClick={() => onErase()}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
            <path d="M9 4.5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9L2 12zM12 9l6 6m0-6-6 6" />
          </svg>
        </button>}
        {onClose && <button type="button" className="pack-link" onClick={onClose}>Готово</button>}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
      </div>
      {preview && <StickerPreview preview={preview} close={back} pick={() => pick(preview.value)} />}
      {manager && <PackManager withStickers={withStickers} back={back} detail={detail} open={setDetail} />}
    </div>
  );
}
