import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { watchPickerSearch } from './pickerSearch';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { usePacks } from '../../data/emojiPacks';
import type { Sticker } from '../../data/stickers';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { SearchField } from '../SearchField/SearchField';
import { usePickerGesture } from './usePickerGesture';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { customEmoji, emojiPacks, isEmojiPack, type EmojiPackId } from '../../data/customEmoji';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import { StickerArt } from './StickerArt';
import { PackManager, type PackId } from './PackManager';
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
      {(near || active) && emojis.map((emoji, index) => {
        const item = customEmoji.get(emoji);
        return (
          <button key={emoji} type="button" className="emoji-panel__item" onClick={() => onPick(emoji)}
            tabIndex={keyboardNavigation ? (active && index === cursor ? 0 : -1) : undefined}
            onFocus={keyboardNavigation ? () => setCursor(index) : undefined}>
            {item ? <StickerArt item={item} label={item.pack + ' · ' + item.title} /> : emoji}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Панель эмодзи как в Telegram: сверху вкладки категорий, ниже все категории подряд с заголовками.
 * Нажатие на вкладку прокручивает к категории, прокрутка подсвечивает вкладку текущей. «Недавние» запоминаются на устройстве.
 */
function EmojiList({ onPick, keyboardNavigation, query, clear, children }: EmojiPanelProps & {
  query: string;
  clear: () => void;
  children: ReactNode;
}) {
  const { emoji } = usePacks();
  const uid = useId();
  // Недавние читаются при открытии панели: пока она открыта, плитки под пальцем не прыгают
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [current, setCurrent] = useState<GroupId>(recent.length > 0 ? 'recent' : 'smileys');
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
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + tab.offsetWidth > strip.clientWidth) {
      strip.scrollBy({ left: offset - (strip.clientWidth - tab.offsetWidth) / 2,
        behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }, [current, emoji]);

  useEffect(() => () => slide.current?.cancel(), []);

  const sections: { id: GroupId; emojis: string[] }[] = [
    ...(recent.length ? [{ id: 'recent' as const, emojis: recent }] : []),
    ...EMOJI_GROUPS.slice(0, 2),
    ...emoji.map(id => ({ id, emojis: emojiPacks[id].emojis })),
    ...EMOJI_GROUPS.slice(2),
  ];
  const ids: GroupId[] = ['recent', ...sections.filter(section => section.id !== 'recent').map(section => section.id)];

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: GroupId) => {
    if (id === 'recent') {
      const updated = readRecent();
      if (updated.length && updated.join() !== recent.join()) setRecent(updated);
    }
    if (query) {
      pending.current = id;
      clear();
      return;
    }
    const box = scroller.current;
    if (id === 'recent' && !recent.length) {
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
    else setCurrent(recent.length ? 'recent' : 'smileys');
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
    if (next === 0 && !readRecent().length) next = event.key === 'ArrowLeft' ? ids.length - 1 : 1;
    go(ids[next]);
    (tabs.current?.children[next] as HTMLButtonElement)?.focus({ preventScroll: true });
  };

  // Подсветка вкладки: последняя категория, чей заголовок уже дошёл до верха прокрутки
  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    let found: GroupId = sections[0].id;
    for (const { id } of sections) {
      const el = section(id);
      if (el && el.offsetTop <= box.scrollTop + 1) found = id;
    }
    if (found && found !== current) setCurrent(found);
  };

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    setCurrent(recent.length ? 'recent' : 'smileys');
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
            {id === 'recent' ? <Clock /> : isEmojiPack(id)
              ? <StickerArt item={emojiPacks[id].items[0]} /> : GROUPS[id].tab}
          </button>
        ))}
      </div>
      <div ref={scroller} className="emoji-panel__scroll" onScroll={onScroll}>
        {query ? <EmojiSearch query={query} onPick={onPick} keyboardNavigation={keyboardNavigation} /> :
          sections.map(({ id, emojis }) => (
            <section key={id} className="emoji-panel__group" data-group={id} aria-label={GROUPS[id].title}
              id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
              role={keyboardNavigation ? 'tabpanel' : undefined}
              aria-labelledby={keyboardNavigation ? `${uid}-tab-${id}` : undefined}>
              <h3 className="emoji-panel__title">{GROUPS[id].title}</h3>
              <EmojiGrid emojis={emojis} active={current === id} onPick={onPick} keyboardNavigation={keyboardNavigation} />
            </section>
          ))}
        {children}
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
  return (
    <div key={query}>
      <h3 className="emoji-panel__title" role="status">{failed ? 'Не удалось загрузить поиск'
        : !index ? 'Загрузка…' : items.length ? 'Результаты поиска' : 'Эмодзи не найдены'}</h3>
      <EmojiGrid emojis={items} active onPick={onPick} keyboardNavigation={keyboardNavigation} />
    </div>
  );
}

export function EmojiPanel({ onPick, keyboardNavigation = true, onSticker, onClose }: EmojiPanelProps) {
  const [stickers, setStickers] = useState(false);
  const [manager, setManager] = useState(false);
  const [detail, setDetail] = useState<PackId>();
  const [search, setSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<Sticker>();
  const [notice, setNotice] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const sticker = stickers && !!onSticker;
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
    writeRecent([emoji, ...readRecent().filter(e => e !== emoji)].slice(0, RECENT_MAX));
  };
  const change = (next: boolean) => {
    if (!onSticker || sticker === next || preview || manager) return;
    clear();
    setStickers(next);
    setNotice(false);
  };
  const gestures = usePickerGesture(change);
  const manage = () => {
    input.current?.blur();
    setManager(true);
  };
  const placeholder = sticker ? 'Поиск стикеров' : 'Поиск эмодзи';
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
      <div className="emoji-panel__content" data-mode={sticker ? 'stickers' : 'emoji'}
        data-switch={!!onSticker || undefined} {...gestures}
        onMouseDown={event => {
          // Иначе blur опустит панель под клавиатуру между mousedown и click.
          if (focused && (event.target as Element).closest('button')) event.preventDefault();
        }}>
        {sticker
          ? <StickerPanel send={onSticker} query={query} clear={clear} manage={manage} preview={preview} setPreview={setPreview}>{searchRow}</StickerPanel>
          : <EmojiList query={query} clear={clear} onPick={pick} keyboardNavigation={keyboardNavigation}>{searchRow}</EmojiList>}
        {!preview && <>
          <button type="button" className="pack-icon emoji-panel__settings" aria-haspopup="dialog"
            aria-label={sticker ? 'Настроить стикеры' : 'Настроить эмодзи'} onClick={manage}><Settings /></button>
          {onClose && <button type="button" className="pack-link" onClick={onClose}>Готово</button>}
          {onSticker && <div className="pack-switch" data-stickers={sticker || undefined}>
            <button type="button" aria-pressed={!sticker} onClick={() => change(false)}>Эмодзи</button>
            <button type="button" aria-pressed={sticker} onClick={() => change(true)}>Стикеры</button>
          </div>}
        </>}
        {notice && <span className="pack-notice" role="status">Недостаточно места в названии</span>}
      </div>
      {manager && <PackManager sticker={sticker} back={back} detail={detail} open={setDetail} />}
    </div>
  );
}
