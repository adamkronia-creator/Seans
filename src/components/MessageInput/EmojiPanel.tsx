import { memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { watchPickerSearch } from './pickerSearch';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { usePacks } from '../../data/emojiPacks';
import { stickers, stickerByValue } from '../../data/stickers';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { SearchField } from '../SearchField/SearchField';
import { usePickerGesture } from './usePickerGesture';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { customEmoji, emojiByStickerId, emojiPacks, type EmojiPackId } from '../../data/customEmoji';
import Smile from '../../assets/icons/solar/smile-circle.svg?react';
import Flag from '../../assets/icons/solar/flag.svg?react';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import { StickerArt, PauseArt } from './StickerArt';
import { PackManager } from './PackManager';
import Heart from '../../assets/icons/solar/heart.svg?react';
import { StickerButton, StickerPreview, type Preview, type ShowPreview } from './StickerButton';
import Calm from '../../assets/icons/solar/meditation-round.svg?react';
import Support from '../../assets/icons/solar/shield-user.svg?react';
import Journal from '../../assets/icons/solar/notebook.svg?react';
import Calendar from '../../assets/icons/solar/calendar-date.svg?react';
import Welcome from '../../assets/icons/solar/chat-round-dots.svg?react';
import Pulse from '../../assets/icons/solar/pulse-2.svg?react';
import { withTone } from '../../data/emojiVariants';
import { readHistory, remember, rankedHistory, searchBoost } from './emojiHistory';
import { EraseButton, eraseQuery } from './EraseButton';
import './EmojiPanel.css';

type GroupId = EmojiGroupId | EmojiPackId | `session-${string}` | 'recent' | 'favorites';
interface Section {
  id: GroupId;
  title: string;
  tab: ReactNode;
  emojis?: string[];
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

// Как и в системном каталоге, у каждого эмодзи одно место в ленте.
// Поиск по ассоциациям при этом может находить его по нескольким темам.
const sessionGroups: Section[] = ([
  { id: 'session', title: 'Поддержка', tab: <Support />,
    keys: 'support growth anchor light rainbow summit progress' },
  { id: 'session-calm', title: 'Спокойствие', tab: <Calm />,
    keys: 'pause relief sleep water candle music charge home balance' },
  { id: 'session-feelings', title: 'Эмоции', tab: <Pulse />,
    keys: 'thoughts joy anger anxiety doubt shy tired proud release' },
  { id: 'session-empathy', title: 'Сопереживание', tab: <Heart />,
    keys: 'listen privacy tears tissue hug healing umbrella' },
  { id: 'session-practice', title: 'Практики', tab: <Journal />,
    keys: 'journal breath insight lotus stones shield stop key compass puzzle letter goal checklist explore mind change' },
  { id: 'session-booking', title: 'Организация приёма', tab: <Calendar />,
    keys: 'booking time bell hourglass' },
  { id: 'session-greeting', title: 'Приветствие и завершение', tab: <Welcome />,
    keys: 'chair talk video thanks' },
] as const).map(({ keys, ...group }) => {
  const members = new Set(keys.split(' ').map(key => 'session/' + key));
  const { emojis, items } = emojiPacks.session;
  return {
    ...group,
    emojis: emojis.filter((_, i) => members.has(items[i].id)),
  };
});

interface EmojiPanelProps {
  onPick: (emoji: string) => boolean | void;
  canErase?: boolean;
  hidden?: boolean;
  onErase?: (forward?: boolean) => void;
  withStickers?: boolean;
  onClose?: () => void;
  keyboardNavigation?: boolean;
}

// Заголовки и высоты категорий остаются в ленте для точных переходов.
// В DOM нужны только кнопки видимых категорий и небольшого запаса рядом.
interface GridProps extends EmojiPanelProps {
  setPreview: ShowPreview;
}

// Высота каждой категории остаётся постоянной. В длинных разделах и в
// результатах поиска держим только видимые строки и запас до/после них.
const WINDOW_ROWS = 12;
const BUFFER_ROWS = 2;

const EmojiGrid = memo(function EmojiGrid({ emojis, active, onPick, setPreview, keyboardNavigation, search }: GridProps & {
  emojis: string[];
  active: boolean;
  search?: string;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [firstRow, setFirstRow] = useState(0);
  const nextFocus = useRef<number>();
  const columns = 8;
  const count = emojis.length;
  const rows = Math.ceil(count / columns);
  const maxRow = Math.max(0, rows - WINDOW_ROWS);
  const first = Math.min(maxRow, firstRow) * columns;
  const last = Math.min(first + WINDOW_ROWS * columns, count);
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
  const cell = 'var(--picker-cell)';
  return (
    <div ref={grid} className="emoji-panel__grid" onKeyDown={keyboardNavigation ? navigate : undefined}
      style={{ height: `calc(${rows} * ${cell})`, paddingTop: `calc(${first / columns} * ${cell})` }}>
      {visible && emojis.slice(first, last).map((value, offset) => (
        <StickerButton key={value} value={value} setPreview={setPreview} onPick={() => onPick(value)}
          tabIndex={keyboardNavigation ? (active && first + offset === entry ? 0 : -1) : undefined}
          onFocus={keyboardNavigation ? () => setCursor(first + offset) : undefined} />
      ))}
    </div>
  );
});

type SearchIndex = typeof import('./emojiSearch');

function EmojiList({ query, clear, searching, index, failed, children, ...gridProps }: GridProps & {
  children: ReactNode;
  query: string;
  clear: () => void;
  searching: boolean;
  index?: SearchIndex;
  failed: boolean;
}) {
  const { keyboardNavigation, withStickers } = gridProps;
  const { emoji, recent: used, favorites, tone } = usePacks();
  const uid = useId();
  const paused = useContext(PauseArt);
  // Снимок на открытие: повторные нажатия не сдвигают плитки.
  const [history, setHistory] = useState(readHistory);
  useEffect(() => {
    if (searching) setHistory(readHistory());
  }, [searching]);
  const [showEmpty, setShowEmpty] = useState(false);
  const boost = useMemo(() => searchBoost(history), [history]);
  const starred = useMemo(() => favorites.filter(value => withStickers || !stickerByValue.has(value)), [favorites, withStickers]);
  const extra = useMemo(() => starred.filter(value => stickerByValue.has(value)), [starred]);
  const recent = useMemo(() => {
    const values = new Set(rankedHistory(history, starred));
    if (withStickers) {
      for (const id of used) {
        const value = emojiByStickerId.get(id) ?? stickers.get(id)?.value;
        if (value) values.add(value);
      }
    }
    return [...values].filter(value => !customEmoji.has(value) || extra.includes(value) ||
      emoji.some(id => emojiPacks[id].emojis.includes(value))).slice(0, 24);
  }, [history, starred, emoji, used, withStickers, extra]);
  const matches = useMemo(() => query && index
    ? index.findEmoji(query, emoji, extra, !!withStickers, tone, boost) : [],
    [query, index, emoji, extra, withStickers, tone, boost]);
  const hasRecent = !!recent.length;
  const first = hasRecent || showEmpty ? 'recent' : starred.length ? 'favorites' : 'smileys';
  const [current, setCurrent] = useState<GroupId>(first);
  const scroller = useRef<HTMLDivElement>(null);
  const pending = useRef<GroupId>();
  const position = useRef<{ id: GroupId; offset: number }>();
  const inSession = current.startsWith('session') && emoji.includes('session');
  const focusTab = useRef(false);
  const [fast, setFast] = useState(false);
  const lastScroll = useRef({ y: 0, time: 0 });
  const settle = useRef<number>();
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
    const tab = strip?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    const capsule = strip?.querySelector<HTMLElement>('.emoji-panel__categories');
    if (!strip || !tab || !capsule) return;
    if (focusTab.current) {
      focusTab.current = false;
      tab.focus({ preventScroll: true });
    }
    const fade = () => {
      capsule.toggleAttribute('data-more', capsule.scrollLeft + capsule.clientWidth < capsule.scrollWidth - 1);
    };
    const align = () => {
      if (capsule.contains(tab)) reveal(capsule, tab);
      reveal(strip, capsule.contains(tab) ? capsule : tab);
      fade();
    };
    align();
    capsule.addEventListener('scroll', fade);
    const resize = new ResizeObserver(align);
    resize.observe(capsule);
    return () => {
      capsule.removeEventListener('scroll', fade);
      resize.disconnect();
    };
  }, [current, emoji, favorites]);

  useEffect(() => () => {
    slide.current?.cancel();
    clearTimeout(settle.current);
  }, []);

  const shortcuts: Section[] = [
    { id: 'recent', title: 'Недавние', tab: <Clock />, emojis: recent },
    ...(starred.length ? [{ id: 'favorites' as const, title: 'Избранное', tab: <Heart />, emojis: starred }] : []),
  ];
  const bundles: Section[] = emoji.map(id => ({
    id, ...emojiPacks[id], tab: <StickerArt item={emojiPacks[id].items[0]} />,
  }));
  const catalog = useMemo(() => tone ? system.map(group => ({
    ...group, emojis: group.emojis.map(value => withTone(value, tone)),
  })) : system, [tone]);
  const categories: Section[] = [...shortcuts, ...catalog,
    ...bundles.flatMap(pack => pack.id === 'session' ? sessionGroups : [pack])];
  const sections = hasRecent || showEmpty ? categories : categories.slice(1);
  const ids = categories.map(section => section.id);
  const visibleTabs = [...shortcuts, ...(inSession ? catalog.slice(0, 1) : catalog),
    ...bundles.flatMap(pack => pack.id === 'session' && inSession ? sessionGroups : [pack])];

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: GroupId) => {
    if (id === 'recent') {
      setHistory(readHistory());
      setShowEmpty(true);
    }
    if (searching) clear();
    pending.current = id;
    setCurrent(id);
    if (!query && id === current && id !== 'recent') jump(id);
  };
  const jump = (id: GroupId) => {
    const box = scroller.current;
    const target = section(id);
    if (!box || !target) return;
    // Сразу ставим список на нужный заголовок. Анимируем только содержимое
    // категории, чтобы прокрутка через промежуточные разделы не меняла вкладку.
    slide.current?.cancel();
    box.scrollTo({ top: id === 'recent' ? 0 : target.offsetTop, behavior: 'instant' });
    pending.current = undefined;
    const previous = position.current?.id ?? first;
    position.current = id === 'recent' ? undefined : { id, offset: 0 };
    lastScroll.current.time = 0;
    if (id !== previous && !reducedMotion()) {
      const dx = ids.indexOf(id) > ids.indexOf(previous) ? 24 : -24;
      slide.current = target.animate(
        [{ translate: `${dx}px 0`, opacity: .65 }, { translate: '0 0', opacity: 1 }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  };

  useLayoutEffect(() => {
    const box = scroller.current!;
    if (query) {
      position.current = undefined;
      box.scrollTop = 0;
      return;
    }
    if (pending.current) return jump(pending.current);
    const { id, offset } = position.current ?? { id: first, offset: 0 };
    const target = section(id);
    box.scrollTop = position.current && target ? target.offsetTop + offset : 0;
    setCurrent(target ? id : first);
  }, [query, recent, emoji, searching]);

  useLayoutEffect(() => {
    if (!query && pending.current) jump(pending.current);
  }, [current]);

  const navigateTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const tabs = visibleTabs.map(tab => tab.id);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
      case 'ArrowRight': next = (index + 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      case 'ArrowDown':
        event.preventDefault();
        section(tabs[index])?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
        return;
      default: return;
    }
    event.preventDefault();
    focusTab.current = tabs[next] !== current;
    go(tabs[next]);
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    const time = performance.now();
    const dt = time - lastScroll.current.time;
    if (dt < 100 && Math.abs(box.scrollTop - lastScroll.current.y) > Math.max(12, dt)) setFast(true);
    lastScroll.current = { y: box.scrollTop, time };
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setFast(false), 120);
    if (query) return;
    let found: GroupId = sections[0].id;
    const top = box.scrollTop + 1;
    for (const el of box.children) {
      if (!(el instanceof HTMLElement) || !el.dataset.group) continue;
      if (el.offsetTop > top) break;
      found = el.dataset.group as GroupId;
    }
    position.current = box.scrollTop > 0
      ? { id: found, offset: box.scrollTop - (section(found)?.offsetTop ?? 0) } : undefined;
    if (found !== current) setCurrent(found);
  };

  const renderTab = ({ id, title, tab }: Section) => (
    <button
      key={id}
      type="button"
      role="tab"
      id={keyboardNavigation ? `${uid}-tab-${id}` : undefined}
      aria-controls={keyboardNavigation && !query && (id !== 'recent' || hasRecent || showEmpty) ? `${uid}-panel-${id}` : undefined}
      tabIndex={keyboardNavigation ? (current === id ? 0 : -1) : undefined}
      onKeyDown={keyboardNavigation ? e => navigateTab(e, visibleTabs.findIndex(tab => tab.id === id)) : undefined}
      aria-selected={current === id}
      aria-label={title}
      title={title}
      className={`emoji-panel__tab${current === id ? ' emoji-panel__tab--on' : ''}`}
      onClick={() => go(id)}
    >
      {tab}
    </button>
  );

  const capsule = (items: Section[], name: string) => (
    <div key={name} className="emoji-panel__categories" role="presentation" data-pack={name}>
      {items.map(renderTab)}
    </div>
  );

  return (
    <>
      <div ref={tabs} className="emoji-panel__tabs" role="tablist" aria-label={withStickers ? 'Категории эмодзи и стикеров' : 'Категории эмодзи'}>
        {shortcuts.map(renderTab)}
        {inSession ? renderTab(catalog[0]) : capsule(catalog, 'system')}
        {bundles.map(pack => pack.id === 'session' && inSession
          ? capsule(sessionGroups, 'session') : renderTab(pack))}
      </div>
      <div ref={scroller} className="emoji-panel__scroll" onScroll={onScroll}>
        {children}
        <PauseArt.Provider value={fast || paused}>
          {query ? (
            <div className="emoji-panel__results">
              <h3 className="emoji-panel__title" role="status">{failed ? 'Не удалось загрузить поиск'
                : !index ? 'Загрузка…' : matches.length ? 'Результаты поиска' : 'Ничего не найдено'}</h3>
              {index && !matches.length && <p className="emoji-panel__empty">Попробуйте другое слово или вставьте эмодзи</p>}
              {!!matches.length && <EmojiGrid search={query} emojis={matches} active {...gridProps} />}
            </div>
          ) : sections.map(({ id, title, emojis }) => (
            <section key={id} className="emoji-panel__group" data-group={id} aria-label={title}
              id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
              role={keyboardNavigation ? 'tabpanel' : undefined}
              aria-labelledby={keyboardNavigation && visibleTabs.some(tab => tab.id === id) ? `${uid}-tab-${id}` : undefined}>
              <h3 className="emoji-panel__title">{title}</h3>
              {id === 'recent' && !hasRecent && <p className="emoji-panel__empty" role="status">Пока нет недавних эмодзи{withStickers && ' и стикеров'}</p>}
              {!!emojis?.length && <EmojiGrid emojis={emojis} active={current === id} {...gridProps} />}
            </section>
          ))}
        </PauseArt.Provider>
      </div>
    </>
  );
}

export function EmojiPanel({ onPick, keyboardNavigation = true, withStickers, onErase, onClose, hidden, canErase }: EmojiPanelProps) {
  const gestures = usePickerGesture();
  const [index, setIndex] = useState<SearchIndex>();
  const [failed, setFailed] = useState(false);
  const [background, setBackground] = useState(document.hidden);
  useEffect(() => {
    void import('./emojiSearch').then(setIndex, () => setFailed(true));
    const visibility = () => setBackground(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const [manager, setManager] = useState(false);
  const [detail, setDetail] = useState<EmojiPackId>();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (preview || !origin.current) return;
    const target = origin.current.isConnected ? origin.current :
      gestures.ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    origin.current = null;
    target?.focus({ preventScroll: true });
  }, [preview]);
  const query = search.trim();
  const searching = focused || !!search;

  const nested = !!preview && !preview.holding || manager || searching;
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
    if ((!onErase && !searching) || manager || preview) return;
    const erase = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey ||
          event.shiftKey || (event.key !== 'Backspace' && event.key !== 'Delete')) return;
      const target = event.target;
      const panel = gestures.ref.current;
      if (!panel || panel.closest('[inert]') || !(target instanceof HTMLElement) || target.closest('input, textarea, [contenteditable]') ||
          (target !== document.body && !panel.contains(target))) return;
      event.preventDefault();
      if (searching) {
        if (input.current) eraseQuery(input.current, setSearch, event.key === 'Delete');
      } else onErase?.(event.key === 'Delete');
    };
    document.addEventListener('keydown', erase);
    return () => document.removeEventListener('keydown', erase);
  }, [onErase, manager, preview, searching]);
  const pick = useCallback((emoji: string) => {
    const item = customEmoji.get(emoji);
    const sticker = withStickers && item && stickers.get(item.id);
    if (onPick(sticker ? sticker.value : emoji) === false) return setNotice(true);
    setNotice(false);
    remember(emoji);
    setPreview(undefined);
  }, [onPick, withStickers]);
  const show = useCallback<ShowPreview>((next, button) => {
    if (button && !next?.holding) {
      origin.current = button;
      input.current?.blur();
    }
    setPreview(previous => previous?.holding === next?.holding && previous?.value === next?.value ? previous : next);
  }, []);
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
          if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          const result = gestures.ref.current?.querySelector<HTMLButtonElement>(
            query ? '.emoji-panel__results [data-emoji]' : '.emoji-panel__group [tabindex="0"][data-emoji]');
          if (e.key === 'ArrowDown') result?.focus();
          else if (query && !e.repeat) result?.click();
        }} />
    </div>
  );
  return (
    <div className="emoji-panel" data-no-swipe data-swipe-lock role="group" aria-label="Эмодзи и наборы">
      <div className="picker-wallpaper" aria-hidden />
      <div className="emoji-panel__content" {...gestures} data-holding={preview?.holding || undefined}
        {...(preview && !preview.holding ? { inert: '' } : {})}
        onMouseDown={event => {
          // Иначе blur опустит панель под клавиатуру между mousedown и click.
          if (focused && (event.target as Element).closest('button')) event.preventDefault();
        }}>
        <button type="button" className="pack-icon emoji-panel__settings" aria-haspopup="dialog"
          aria-label={withStickers ? 'Настроить эмодзи и стикеры' : 'Настроить эмодзи'} onClick={manage}><Settings /></button>
        <PauseArt.Provider value={background || !!hidden || manager || !!preview && !preview.holding}>
          <EmojiList query={query} clear={clear} searching={searching} index={index} failed={failed}
            onPick={pick} keyboardNavigation={keyboardNavigation} withStickers={withStickers} setPreview={show}>{searchRow}</EmojiList>
        </PauseArt.Provider>
        {(onErase || searching) && <EraseButton key={String(searching)} disabled={searching ? !search : !canErase}
          erase={() => searching ? input.current && eraseQuery(input.current, setSearch) : onErase?.()} />}
        {onClose && !searching && <button type="button" className="pack-link" onClick={onClose}>Готово</button>}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
      </div>
      {preview && <StickerPreview key={preview.value} preview={preview} close={back} pick={pick}
        title={index?.emojiTitle(preview.value) ?? customEmoji.get(preview.value)?.title ?? preview.value} />}
      {manager && <PackManager withStickers={withStickers} back={back} detail={detail} open={setDetail} />}
    </div>
  );
}
