import { Button } from '../../components/Controls/Button';
import { useSavePower } from './useSavePower';
import { useEmojiMatches } from './useEmojiMatches';
import { Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { EMOJI_GROUPS, type EmojiGroupId } from '../../data/emojiSet';
import { reducedMotion } from '../../utils/swipe';
import { usePacks } from '../../data/emojiPacks';
import { customEmoji, emojiPacks } from '../../data/customEmoji';
import Clock from '../../assets/icons/solar/clock-circle.svg?react';
import { EmojiRenderer, PauseArt } from './EmojiRenderer';
import Heart from '../../assets/icons/solar/heart.svg?react';
import { GROUPS, packCategories, type PackGroupId } from './emojiCategories';
import { withTone } from '../../data/emojiVariants';
import { readHistory, rankedHistory, searchBoost } from './emojiHistory';
import { EmojiGrid, type GridProps } from './EmojiGrid';

type GroupId = EmojiGroupId | PackGroupId | 'recent' | 'favorites';
interface Section {
  id: GroupId;
  title: string;
  packTitle?: string;
  tab: ReactNode;
  emojis?: string[];
}

const system = EMOJI_GROUPS.map(group => ({ ...group, ...GROUPS[group.id] }));

function reveal(strip: HTMLElement, item: HTMLElement) {
  const offset = item.getBoundingClientRect().left - strip.getBoundingClientRect().left;
  if (offset < 0 || offset + item.offsetWidth > strip.clientWidth) {
    strip.scrollBy({ left: offset - (strip.clientWidth - item.offsetWidth) / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
}

export function EmojiList({ query, clear, searching, resultsReady, children, ...gridProps }: GridProps & {
  children: ReactNode;
  query: string;
  clear: () => void;
  searching: boolean;
  resultsReady: (button: HTMLButtonElement | null) => void;
}) {
  const { keyboardNavigation } = gridProps;
  const { emoji, favorites: starred, tone, animate } = usePacks();
  const uid = useId();
  const paused = useContext(PauseArt);
  const savePower = useSavePower();
  // Снимок на открытие: повторные нажатия не сдвигают плитки.
  const [history, setHistory] = useState(readHistory);
  useEffect(() => {
    if (searching) setHistory(readHistory());
  }, [searching]);
  const [showEmpty, setShowEmpty] = useState(false);
  const boost = useMemo(() => searchBoost(history), [history]);
  const recent = useMemo(() => {
    const values = rankedHistory(history, starred);
    return values.filter(value => !customEmoji.has(value) ||
      emoji.some(id => emojiPacks[id].emojis.includes(value))).slice(0, 24);
  }, [history, starred, emoji]);
  const { matches, failed, loaded } = useEmojiMatches(query, emoji, tone, boost);
  const hasRecent = !!recent.length;
  const first = hasRecent || showEmpty ? 'recent' : starred.length ? 'favorites' : 'smileys';
  const [current, setCurrent] = useState<GroupId>(first);
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (loaded || failed) resultsReady(scroller.current?.querySelector<HTMLButtonElement>('.emoji-panel__results [data-emoji]') ?? null);
  }, [loaded, failed, resultsReady]);
  const pending = useRef<GroupId>();
  const position = useRef<{ id: GroupId; offset: number }>();
  const activePack = emoji.find(id => packCategories[id].some(group => group.id === current));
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
  }, [current, emoji, starred]);

  useEffect(() => () => {
    slide.current?.cancel();
    clearTimeout(settle.current);
  }, []);

  const shortcuts: Section[] = [
    { id: 'recent', title: 'Недавние', tab: <Clock />, emojis: recent },
    ...(starred.length ? [{ id: 'favorites' as const, title: 'Избранное', tab: <Heart />, emojis: starred }] : []),
  ];
  const bundles = emoji.map(id => ({
    id, title: emojiPacks[id].title, tab: <EmojiRenderer item={emojiPacks[id].items[0]} still />,
  }));
  const catalog = useMemo(() => tone ? system.map(group => ({
    ...group, emojis: group.emojis.map(value => withTone(value, tone)),
  })) : system, [tone]);
  const categories: Section[] = [...shortcuts, ...catalog,
    ...emoji.flatMap(id => packCategories[id])];
  const sections = hasRecent || showEmpty ? categories : categories.slice(1);
  const ids = categories.map(section => section.id);
  const visibleTabs = [...shortcuts, ...(activePack ? catalog.slice(0, 1) : catalog),
    ...bundles.flatMap<Section>(pack => pack.id === activePack ? packCategories[pack.id] : [pack])];

  const section = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`) ?? null;

  const go = (id: GroupId) => {
    // Только явный выбор анимированного набора. Прокрутка вкладок и показ
    // миниатюр не должны загружать проигрыватель.
    const pack = emoji.find(packId => packId === id);
    const firstItem = pack && emojiPacks[pack].items[0];
    if (firstItem?.animated && animate && !paused && !savePower && !reducedMotion()) {
      void import('./vectorPlayer').then(m => m.prepare(firstItem.src)).catch(() => {});
    }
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
    <Button
      key={id}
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
    </Button>
  );

  const capsule = (items: Section[], name: string) => (
    <div key={name} className="emoji-panel__categories" role="presentation" data-pack={name}>
      {items.map(renderTab)}
    </div>
  );

  return (
    <>
      <div ref={tabs} className="emoji-panel__tabs" role="tablist" aria-label="Категории эмодзи">
        {shortcuts.map(renderTab)}
        {activePack ? renderTab(catalog[0]) : capsule(catalog, 'system')}
        {bundles.map(pack => pack.id === activePack
          ? capsule(packCategories[pack.id], pack.id) : renderTab(pack))}
      </div>
      {activePack && !query && <h2 className="emoji-panel__pack-title">{emojiPacks[activePack].title}</h2>}
      <div ref={scroller} className="emoji-panel__scroll" onScroll={onScroll}>
        {children}
        <PauseArt.Provider value={fast || paused || savePower}>
          {query ? (
            <div className="emoji-panel__results">
              <h3 className="emoji-panel__title" role="status">{failed ? 'Не удалось загрузить поиск'
                : !loaded ? 'Загрузка…' : matches.length ? 'Результаты поиска' : 'Ничего не найдено'}</h3>
              {loaded && !matches.length && <p className="emoji-panel__empty">Попробуйте другое слово или вставьте эмодзи</p>}
              {!!matches.length && <EmojiGrid search={query} emojis={matches} active {...gridProps} />}
            </div>
          ) : sections.map(({ id, title, emojis, packTitle }) => (
            <Fragment key={id}>
              {packTitle && <h2 className="emoji-panel__pack-title" aria-hidden={activePack === id}>{packTitle}</h2>}
              <section className="emoji-panel__group" data-group={id} aria-label={title}
                id={keyboardNavigation ? `${uid}-panel-${id}` : undefined}
                role={keyboardNavigation ? 'tabpanel' : undefined}
                aria-labelledby={keyboardNavigation && visibleTabs.some(tab => tab.id === id) ? `${uid}-tab-${id}` : undefined}>
                <h3 className="emoji-panel__title">{title}</h3>
                {id === 'recent' && !hasRecent && <p className="emoji-panel__empty" role="status">Пока нет недавних эмодзи</p>}
                {!!emojis?.length && <EmojiGrid emojis={emojis} active={current === id} {...gridProps} />}
              </section>
            </Fragment>
          ))}
        </PauseArt.Provider>
      </div>
    </>
  );
}
