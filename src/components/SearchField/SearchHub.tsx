import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { placePill } from '../../utils/followChips';
import { reducedMotion } from '../../utils/swipe';
import { useLayer } from '../../utils/layer';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconBookmarkMk } from '../ChatItem/ChatIcons';
import { Chip } from '../Chip/Chip';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import './SearchHub.css';

type Scope = 'chats' | 'test' | 'task';
type Entry = {
  id: string;
  name: string;
  short?: string;
  image?: string;
  note: string;
  tags: string[];
};

// В истории хранятся только идентификаторы. Названия и доступность берём из текущего списка.
const key = (scope: Scope) => 'seans-search-recent-v1-' + scope;
const cache = new Map<Scope, string[]>();

function read(scope: Scope) {
  const cached = cache.get(scope);
  if (cached) return cached;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key(scope)) ?? 'null');
    if (Array.isArray(saved)) return saved.filter((id): id is string => typeof id === 'string');
  } catch { /* Хранилище недоступно */ }
  return undefined;
}

function save(scope: Scope, ids: string[]) {
  cache.set(scope, ids);
  try { localStorage.setItem(key(scope), JSON.stringify(ids)); } catch { /* До конца сессии */ }
}

export function recordVisit(scope: Scope, id: string, initial: string[] = []) {
  save(scope, [id, ...(read(scope) ?? initial).filter((other) => other !== id)].slice(0, 20));
}

function Picture({ item }: { item: Entry }) {
  return item.image ? <img className="hub-picture" src={item.image} alt="" /> :
    <span className="hub-picture"><IconBookmarkMk /></span>;
}

interface Props {
  scope: Scope;
  query: string;
  entries: Entry[];
  categories: [string, string][];
  initial?: string[];
  onClose: () => void;
  onOpen: (id: string, origin: HTMLElement) => void;
  quick?: ReactNode;
  hint?: ReactNode;
}

export function SearchHub({ scope, query, entries, categories, initial = [], onClose, onOpen, quick, hint }: Props) {
  const { top } = useLayer();
  useBackHandler(true, onClose);
  useEffect(() => top ? guardBack(onClose) : undefined, [top, onClose]);
  const [category, setCategory] = useState('all');
  const [recent, setRecent] = useState(() => read(scope) ?? initial);
  useLayoutEffect(() => {
    const saved = read(scope);
    if (top && saved) setRecent(saved);
  }, [scope, top]);
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number }>();
  const typed = !!query.trim();
  const tabsList = [...categories];
  if (quick && !typed) tabsList.splice(1, 0, ['quick', 'Быстрый набор']);
  const current = tabsList.findIndex(([id]) => id === category);
  const showQuick = category === 'quick' && !typed && !!quick;
  const recentMode = !typed && category === 'all';
  useLayoutEffect(() => {
    if (current < 0) {
      setCategory('all');
      return;
    }
    const strip = tabs.current;
    if (!strip) return;
    const chips = Array.from(strip.querySelectorAll<HTMLElement>('.chip'));
    const active = chips[current];
    if (!active) return;
    const place = () => {
      placePill(chips, chips.map((chip) => Number(chip === active)));
      const x = active.offsetLeft - strip.scrollLeft;
      if (x < 0 || x + active.offsetWidth > strip.clientWidth) {
        strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2,
          behavior: reducedMotion() ? 'auto' : 'smooth' });
      }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(strip);
    chips.forEach((chip) => observer.observe(chip));
    return () => observer.disconnect();
  }, [current, tabsList.length]);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const node = root.current;
    if (!viewport || !node) return;
    const fit = () => {
      const bottom = node.parentElement?.getBoundingClientRect().bottom ?? innerHeight;
      node.style.bottom = Math.max(0, bottom - viewport.offsetTop - viewport.height) + 'px';
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, []);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const visits = recent.flatMap((id) => byId.get(id) ?? []);
  const rows = recentMode ? visits : entries.filter((entry) => category === 'all' || entry.tags.includes(category));
  const priority = entries.filter((entry) => entry.tags.includes('star'));
  const shortcuts = scope === 'chats' ? entries.filter((entry) => entry.tags.includes('person')) :
    [...new Set([...priority, ...entries])];
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [category, query]);
  const clear = () => {
    save(scope, []);
    setRecent([]);
  };
  const button = (entry: Entry, shortcut: boolean) => (
    <button type="button" className={shortcut ? 'hub-shortcut' : 'hub-row'} key={entry.id}
      aria-label={entry.name} onClick={(event) => onOpen(entry.id, event.currentTarget)}>
      <Picture item={entry} />
      {shortcut ? <span>{entry.short || entry.name}</span> : (
        <span className="hub-caption"><strong>{entry.name}</strong><span>{entry.note}</span></span>
      )}
    </button>
  );

  return (
    <section ref={root} className="search-hub" aria-label="Поиск" data-no-swipe>
      <div ref={tabs} className="hub-tabs" data-hscroll role="group" aria-label="Раздел поиска">
        <span className="chips-pill" aria-hidden="true" />
        {tabsList.map(([id, label]) => (
          <Chip key={id} tone="chat" active={category === id}
            onClick={() => setCategory(id)}>{label}</Chip>
        ))}
      </div>
      <div ref={list} className="hub-results"
        onTouchStart={(event) => {
          const point = event.touches[0];
          start.current = event.touches.length === 1 && !(event.target as Element).closest('[data-hscroll]')
            ? { x: point.clientX, y: point.clientY } : undefined;
        }}
        onTouchCancel={() => { start.current = undefined; }}
        onTouchEnd={(event) => {
          const origin = start.current;
          start.current = undefined;
          if (!origin) return;
          const dx = event.changedTouches[0].clientX - origin.x;
          const dy = event.changedTouches[0].clientY - origin.y;
          if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 2) return;
          const next = tabsList[current + (dx < 0 ? 1 : -1)];
          if (next) setCategory(next[0]);
        }}
      >
        {showQuick ? quick : <>
          {recentMode && shortcuts.length > 0 && (
            <div className="hub-strip" data-hscroll aria-label="Быстрый доступ">
              {shortcuts.slice(0, 10).map((entry) => button(entry, true))}
            </div>
          )}
          {hint}
          <div className="hub-heading">
            <h2 aria-live="polite">{recentMode ? 'Недавние' : typed ? 'Результаты поиска' :
              categories.find(([id]) => id === category)?.[1]}</h2>
            {recentMode && visits.length > 0 && <button type="button" onClick={clear}>Очистить</button>}
          </div>
          {rows.length ? rows.map((entry) => button(entry, false)) : (
            <ChatEmpty scene="search" title={recentMode ? 'История поиска пуста' : typed ? 'Ничего не найдено' : 'Пока пусто'}
              text={recentMode ? 'Введите запрос или выберите раздел вверху.' : typed ? 'Измените запрос или выберите другой раздел.' : 'Попробуйте выбрать другой раздел.'} />
          )}
        </>}
      </div>
    </section>
  );
}
