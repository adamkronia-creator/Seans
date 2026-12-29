import { useLayer } from '../../utils/layer';
import { loadTestSettings } from '../../components/TestSettings/TestSettingsLazy';
import { loadTaskSettings } from '../../components/TestSettings/TaskSettingsLazy';
import { materialAvatar, catalogCover } from '../../utils/materialArt';
import { RemovalDock } from '../../components/FolderMenu/FolderRemoval';
import { getFolder } from '../../data/folders';
import { SearchHub, recordVisit } from '../../components/SearchField/SearchHub';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type UIEvent } from 'react';
import { FilterDock, SearchFilters, SearchTopics } from '../../components/LibraryFilters/SearchFilters';
import { Badge } from '../../components/Badge/Badge';
import { Chip } from '../../components/Chip/Chip';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { IconFavorites, IconTabTests } from '../../components/icons';
import { MaterialFacts } from '../../components/LibraryCard/MaterialFacts';
import { useFolderMenu } from '../../components/FolderMenu/useFolderMenu';
import { EmptyResults, type EmptyAction } from '../../components/LibraryFilters/EmptyResults';
import { IconSliders } from '../../components/LibraryFilters/FilterIcons';
import { FilterSheet } from '../../components/LibraryFilters/FilterSheet';
import { ResultsBar, type FilterToken } from '../../components/LibraryFilters/ResultsBar';
import { LibraryCard } from '../../components/LibraryCard/LibraryCard';
import { useSearchTransition } from '../../components/SearchField/useSearchTransition';
import { SearchField } from '../../components/SearchField/SearchField';
import { ScreenHeader } from '../../components/ScreenHeader/ScreenHeader';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { recentIds, useClientData } from '../../data/clientStore';
import { stopFolderEdit, useFolderEditing, useFrozenWhile } from '../../data/folderEdit';
import { useFolderSections, useFolders } from '../../data/folders';
import type { LibraryItem } from '../../data/library';
import { taskApproachLabel, type Kind } from '../../data/libraryMeta';
import {
  searchPages,
  forSearchTab,
  searchNote,
  searchTabFacet,
  catalogOf,
  countFilters,
  EMPTY_FILTERS,
  hasMarks,
  listIds,
  markedScope,
  NO_MARKS,
  withTaskVariants,
  withLibrarySearchFacets,
  relaxations,
  type Catalog,
  type Listing,
  type Marks,
  type Relaxation,
  type ScopeContext,
  type ViewQuery,
} from '../../data/libraryQuery';
import { clearFilters, readLibraryView, setFilters, setQuery, toggleOption, useLibraryView } from '../../data/libraryView';
import { plural } from '../../data/taskValues';
import { centerChips } from '../../utils/centerChips';
import { useFloatingSearch } from '../../utils/floatingRow';
import { useCatalogLayout } from './useCatalogLayout';
import { useListMotion } from '../../utils/listMotion';
import { followChips, placePill, type PositionVia } from '../../utils/followChips';
import { switchTab, useChipsDrag, useTabSwipe } from '../../utils/tabNav';
import { useTaskVariants } from '../../data/taskVariants';
import { taskSettings } from '../../data/taskSettings';
import { testCardDescription } from '../../data/testSettings';
import { ChatsHeader } from '../MessagesPage/ChatsHeader';
import { useLibrarySelection } from './LibrarySelection';
import '../MessagesPage/MessagesPage.css';
import { isWhiteBackground } from '../../utils/appearance';
import { reducedMotion } from '../../utils/swipe';
import { normalize } from '../../utils/ruText';
import './LibraryPage.css';
import './LibraryPage.pm.css';
import { useSectionSettings, type CatalogLayout } from '../../data/sectionSettings';
import '../../components/TestSettings/TaskHeader.css';
import './Catalog.css';
import './CatalogMotion.css';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import { filterTokens, SearchNotice, SEARCH_HINTS, QuickFilters, LibrarySearchRow } from './LibrarySearch';

type Noun = [string, string, string];

interface LibraryPageProps {
  /** Что показываем: тесты или задания (от этого зависят «недавние», фильтры и тексты) */
  kind: Kind;
  title: string;
  searchPlaceholder: string;
  items: LibraryItem[];
  favorites: ReadonlySet<string>;
  /** Закреплённые: идут в списке первыми */
  pinned: ReadonlySet<string>;
  /** Добавить в избранное или убрать сразу несколько (выбор в списке) */
  onSetFavorites: (ids: string[], on: boolean) => void;
  /** Закрепить или открепить сразу несколько */
  onSetPinned: (ids: string[], on: boolean) => void;
  /** Нажатие на карточку (открыть настройку) */
  onOpen?: (item: LibraryItem, origin: HTMLElement) => void;
  /** Подписи для экранных читалок и пустых состояний; noun — «тест», «теста», «тестов» */
  /** Шапка и чипсы как в «Диалогах» */
  chatLike?: boolean;
  labels: { all: string; filters: string; noun: Noun; everywhere: string };
}

/** 'all', 'favorites' или номер папки */
type Section = string;

const FAVORITES = 'favorites';
const SECTION_CHIP = ':scope > .chip[aria-pressed]';

/** Поиск всегда учитывает релевантность, даже когда каталог отсортирован вручную. */
const SORT: ViewQuery['sort'] = 'auto';

const ONLY_FAVORITES: Marks = { favorites: true, recent: false };
const marksOf = (id: Section): Marks => (id === FAVORITES ? ONLY_FAVORITES : NO_MARKS);

/** Раздел охватывает весь каталог: «Все» и «Избранное» (у папки только то, что в неё выбрано) */
const wholeCatalog = (id: Section) => id === 'all' || id === FAVORITES;

/** Что написано там, где нет ничего и нет ни запроса, ни фильтров: зависит от раздела (заголовок и пояснение) */
function emptyText(marks: Marks, whole: boolean, task: boolean): { title: string; text: string } {
  if (marks.favorites) return { title: 'В избранном пусто', text: 'Отмечайте сердечком нужные материалы — они появятся здесь.' };
  if (task && !whole) return { title: 'Сборник пуст', text: 'Удерживайте название сборника и выберите «Настроить сборник», чтобы добавить задания.' };
  return whole
    ? { title: 'Пока пусто', text: 'Материалов здесь пока нет.' }
    : { title: 'Папка пуста', text: 'Чтобы добавить, удерживайте название папки и выберите «Настроить папку».' };
}

const whereText = (m: Marks) => (m.favorites ? 'Среди избранного' : '');

/** Порция карточек: длинный каталог показывается по мере прокрутки, а не весь сразу */
const STEP = 30;

interface ListProps {
  searchRow?: ReactNode;
  section: Section;
  scrollPositions: Map<Section, number>;
  catalog: Catalog;
  ctx: ScopeContext;
  listing: Listing;
  query: ViewQuery;
  /** Исходный запрос, как его набрал человек */
  typed: string;
  noun: Noun;
  everywhere: string;
  empty: { title: string; text: string };
  tokens: FilterToken[];
  resetKey: string;
  pinned: ReadonlySet<string>;
  selected: readonly string[];
  onHold: (item: LibraryItem) => void;
  onOpen: (item: LibraryItem, origin: HTMLElement) => void;
  onRelax: (r: Relaxation) => void;
  onResetFilters: () => void;
  onSetFavorites: LibraryPageProps['onSetFavorites'];
  selecting: boolean;
  catalogLayout: CatalogLayout;
  descriptions: boolean;
  animateFilterRemoval: boolean;
}

/** Страница пейджера: выбранные фильтры и пояснения над карточками, карточки или пустая выдача; у каждой страницы своя прокрутка */
function LibraryList(p: ListProps) {
  const { catalog, listing, ctx } = p;
  const scroller = useRef<HTMLDivElement>(null);
  const { section, scrollPositions } = p;
  // Смена порядка пересоздаёт пейджер. Запоминаем позицию по id, а не по номеру страницы.
  useLayoutEffect(() => {
    const list = scroller.current;
    if (!list) return;
    list.scrollTop = scrollPositions.get(section) ?? 0;
    return () => { scrollPositions.set(section, list.scrollTop); };
  }, [scrollPositions, section]);
  const more = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const [limit, setLimit] = useState(STEP);
  const total = listing.ids.length;
  const shown = Math.min(limit, total);

  // При снятии фильтра сохраняем позицию и уже показанные карточки для перехода.
  const lastReset = useRef(p.resetKey);
  useEffect(() => {
    if (lastReset.current === p.resetKey) return;
    lastReset.current = p.resetKey;
    if (p.animateFilterRemoval) return;
    setLimit(STEP);
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [p.resetKey, p.animateFilterRemoval]);

  // Дошли до конца показанного — добавляем ещё порцию
  useEffect(() => {
    const el = more.current;
    if (!el || shown >= total) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && setLimit((l) => l + STEP), { root: scroller.current, rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total]);

  const feed = p.catalogLayout === 'feed';
  const illustrated = feed || p.catalogLayout === 'cards';
  const tiles = p.catalogLayout === 'tiles';
  const grid = tiles && isWhiteBackground();
  useListMotion(rows, {
    attr: 'data-item', view: p.catalogLayout + p.resetKey, enter: p.animateFilterRemoval || grid,
    leave: illustrated || grid, animateViewChange: p.animateFilterRemoval, grid,
  });

  const search = listing.search;
  const notes: string[] = [];
  if (search?.fixes.length) notes.push(search.fixes.map((f) => `Показано для «${f.to}» вместо «${f.from}»`).join('; '));
  if (search?.partial && total > 0) notes.push('Совпали не все слова запроса: показано, что подходит хотя бы по части');

  const describe = (n: number) => `${n} ${plural(n, p.noun)}`;
  const marked = hasMarks(ctx.marks);
  const setFavorites = p.onSetFavorites;

  const cards = (
    <ul ref={rows} className={`library-page__list${illustrated ? ' library-page__list--cards catalog-cards' : tiles ? ' catalog-test-tiles' : ' catalog-list'}`}>
      {listing.ids.slice(0, shown).map((id) => {
        const entry = catalog.byId.get(id);
        if (!entry) return null;
        const facts = illustrated
          ? <MaterialFacts kind={catalog.kind} item={entry.item} details={entry.d} />
          : undefined;
        const favorite = ctx.favorites.has(id);
        return (
          <LibraryCard
            key={id}
            test={entry.item}
            cover={illustrated ? catalogCover(entry.item, feed) : undefined}
            tile={tiles}
            coverBadge={catalog.kind === 'task' ? taskApproachLabel(id) : entry.item.abbr}
            description={!p.descriptions ? false : illustrated && catalog.kind === 'test' ? testCardDescription(id) : undefined}
            favorite={favorite}
            hasVariant={entry.d.facets.authorship?.includes('custom')}
            onFavoriteChange={(on) => setFavorites([id], on)}
            selecting={p.selecting}
            onClick={p.onOpen}
            facts={facts}
            pinned={p.pinned.has(id)}
            selected={p.selected.includes(id)}
            onLongPress={p.onHold}
          />
        );
      })}
    </ul>
  );

  let empty;
  if (total === 0 && ctx.scope.length === 0 && !marked) {
    empty = <EmptyState scene={ctx.marks.favorites ? 'favorites' : catalog.kind} icon={ctx.marks.favorites ? <IconFavorites /> : <IconTabTests />} title={p.empty.title} text={p.empty.text} />;
  } else if (total === 0) {
    const label = (r: Relaxation) =>
      r.type === 'option'
        ? `Без фильтра «${r.label}»`
        : r.type === 'filters'
          ? 'Сбросить все фильтры'
          : r.type === 'mark' || r.type === 'scope'
            ? p.everywhere
            : 'Очистить запрос';
    const actions: EmptyAction[] = relaxations(catalog, p.query, ctx).map((r) => ({
      key: r.type === 'option' ? `${r.facet}:${r.option}` : r.type === 'mark' ? `mark:${r.mark}` : r.type,
      label: label(r),
      count: r.count,
      onClick: () => p.onRelax(r),
    }));
    const typed = p.typed.trim();
    const words = normalize(typed) !== '';
    const filtered = countFilters(p.query.filters) > 0;
    const where = whereText(ctx.marks);
    const text =
      words && filtered
        ? `${where ? `${where} по` : 'По'} запросу «${typed}» и выбранным фильтрам ничего нет.`
        : words
          ? where
            ? `${where} по запросу «${typed}» ничего нет.`
            : `По запросу «${typed}» ничего нет. Проверьте написание или попробуйте другое слово.`
          : filtered
            ? `${where ? `${where} нет` : 'Нет'} материалов, которые подходят под все выбранные фильтры.`
            : p.empty.text;
    empty = <EmptyResults title={words || filtered ? 'Ничего не нашлось' : 'Здесь пусто'} text={text} actions={actions} describe={describe} />;
  }

  return (
    <div ref={scroller} className="library-page__page" data-material-feed={illustrated && total > 0 ? p.catalogLayout : undefined} data-filter-removal={p.animateFilterRemoval ? '' : undefined}>
      {p.searchRow}
      {(ctx.scope.length > 0 || marked) && <ResultsBar tokens={p.tokens} onResetFilters={p.onResetFilters} notes={notes} />}
      {cards}
      {empty}
      {shown < total && <div ref={more} className="library-page__more" aria-hidden="true" />}
    </div>
  );
}

/**
 * Библиотека для психолога: все тесты (или задания) приложения. Интерфейс общий,
 * потому что разделы «Диагностика» и «Задания» устроены одинаково.
 *
 * Разделы — страницы пейджера: «Все», «Избранное» и папки. Список можно листать пальцем,
 * а чипсы идут следом: выбранный выходит из капсулы отдельной плашкой (Chip.css, split). Долгое нажатие на «Все» и на папку открывает меню (useFolderMenu).
 * Поверх любого раздела работают поиск по словам и фильтры (лист «Фильтры»); выбранные фильтры и пояснения к выдаче стоят над списком.
 * Состояние лежит в libraryView.ts, поэтому после открытия теста запрос и фильтры на месте.
 */
export function LibraryPage({ kind, title, searchPlaceholder, items, favorites, pinned, onSetFavorites, onSetPinned, onOpen, labels, chatLike }: LibraryPageProps) {
  const { top } = useLayer();
  // После отрисовки активной библиотеки готовим только её экран настроек. При экономии трафика ждём нажатия.
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!top || connection?.saveData) return;
    const prepare = () => {
      const load = kind === 'test' ? loadTestSettings : loadTaskSettings;
      void load().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(prepare);
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(prepare, 150);
    return () => window.clearTimeout(timer);
  }, [top, kind]);

  const catalogDesign = Boolean(chatLike);
  // В обеих темах доступны одинаковые фильтры, подсказки и вкладки.
  const lightSearch = catalogDesign;
  const [expanded, setExpanded] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const scope = kind === 'test' ? 'tests' : 'tasks';
  const { layout: preferredLayout, descriptions } = useSectionSettings(scope);
  const layout = useCatalogLayout(root, preferredLayout);
  const [section, setSection] = useState<Section>('all');
  // Пока страницы ведёт палец, чипс подсвечивает ту, что ближе к положению; отпустили — выбранный раздел
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | 'filters'>(null);

  const [toast, say] = useToast();
  const [showAll, setShowAll] = useState(false);
  const [searching, setSearching] = useSearchTransition(root, () => {
    const saved = readLibraryView(kind);
    return saved.query !== '' || countFilters(saved.filters) > 0;
  });
  const closeSearch = useCallback(() => {
    input.current?.blur();
    setQuery(kind, '');
    clearFilters(kind);
    setShowAll(false);
    setExpanded(null);
    setSearching(false);
  }, [kind, setSearching]);
  const client = useClientData();
  const view = useLibraryView(kind);
  const folders = useFolders(scope);
  // Пока чипсы переставляют, страницы пейджера стоят в прежнем порядке (см. useFrozenWhile); чипсы показывают живой порядок
  const liveSections = useFolderSections(scope);
  const editing = useFolderEditing(scope);
  const sections = useFrozenWhile(editing, liveSections);
  const scrollPositions = useRef(new Map<Section, number>());
  useLayoutEffect(() => {
    for (const id of scrollPositions.current.keys()) {
      if (!sections.includes(id)) scrollPositions.current.delete(id);
    }
  }, [sections]);
  const folderMenu = useFolderMenu(scope);
  const input = useRef<HTMLInputElement>(null);
  const wasSearching = useRef(searching);
  useLayoutEffect(() => {
    if (isWhiteBackground() && searching && !wasSearching.current) input.current?.focus({ preventScroll: true });
    const leaving = wasSearching.current && !searching;
    wasSearching.current = searching;
    if (!leaving || !lightSearch || isWhiteBackground() || reducedMotion()) return;
    root.current?.querySelectorAll(':scope > .library-page__body, :scope > .chats-header > .screen-header__chips')
      .forEach(el => el.animate({ opacity: [0, 1] }, { duration: 180, easing: 'ease-out' }));
  }, [searching, lightSearch]);
  const catalogChips = useRef<HTMLDivElement>(null);

  const variants = useTaskVariants();
  const catalog = useMemo(() => {
    const base = withTaskVariants(catalogOf(kind, items),
      new Set(variants.filter((v) => !v.deleted).map((v) => v.baseId)));
    return lightSearch ? withLibrarySearchFacets(base) : base;
  }, [kind, items, variants, lightSearch]);

  const liveOrder = liveSections.join('|');
  /** Страницы пейджера привязаны к номерам, поэтому когда папки добавили, убрали или переставили, пейджер строится заново */
  const order = sections.join('|');

  // Открытую папку удалили: остаёмся на «Все»
  useEffect(() => {
    if (!sections.includes(section)) setSection('all');
  }, [sections, section]);
  const everything = useMemo(() => items.map((t) => t.id), [items]);
  /** Недавние от самых свежих */
  const recent = useMemo(() => recentIds(client, kind).filter((id) => catalog.byId.has(id)), [client, kind, catalog]);

  /** Материалы каждого раздела: идентификаторы в порядке раздела (в папке — те, что в неё выбраны) */
  const bases = useMemo(
    () =>
      sections.map((id) => {
        if (wholeCatalog(id)) return everything;
        const members = new Set(folders.find((f) => f.id === id)?.ids);
        return items.filter((t) => members.has(t.id)).map((t) => t.id);
      }),
    [sections, everything, items, folders],
  );
  const scopes = useMemo(() => bases.map((base, i) => markedScope(base, marksOf(sections[i]), favorites, recent)), [bases, sections, favorites, recent]);

  // Запрос, страницы поиска и счётчик обновляются за один рендер.
  const deferredQuery = useDeferredValue(lightSearch ? '' : view.query);
  const searchQuery = lightSearch ? view.query : deferredQuery;
  // Поиск идёт по всей библиотеке. Папки под ним сохраняют содержимое и прокрутку.
  const query = catalogDesign ? '' : searchQuery;
  const filters = catalogDesign ? EMPTY_FILTERS : view.filters;
  const q = useMemo<ViewQuery>(() => ({ query, filters, sort: SORT }), [query, filters]);
  const results = useMemo(() => {
    if (!catalogDesign || !searching) return null;
    const common = lightSearch ? forSearchTab(kind, view.filters, 'all') : view.filters;
    const listing = listIds(catalog, { query: searchQuery, filters: common, sort: SORT }, everything, favorites);
    const tabs = lightSearch ? searchPages(catalog, view.filters, listing.ids) : null;
    return { ...listing, tabs };
  }, [catalogDesign, searching, lightSearch, kind, catalog, searchQuery, view.filters, everything, favorites]);
  const tabs = results?.tabs;
  const matches = tabs ? tabs.pages[tabs.index].ids : results?.ids ?? [];
  const listings = useMemo(
    () =>
      scopes.map((scope) => {
        const listing = listIds(catalog, q, scope, favorites);
        // Закреплённые стоят первыми, пока нет запроса: при поиске порядок задаёт совпадение
        if (normalize(query) !== '' || !listing.ids.some((id) => pinned.has(id))) return listing;
        return { ...listing, ids: [...listing.ids.filter((id) => pinned.has(id)), ...listing.ids.filter((id) => !pinned.has(id))] };
      }),
    [catalog, q, scopes, favorites, pinned, query],
  );
  const narrowed = normalize(query) !== '' || countFilters(filters) > 0;
  const activeCount = countFilters(view.filters);
  const resetKey = `${query}|${JSON.stringify(filters)}`;

  const index = Math.max(0, sections.indexOf(section));
  const inList = catalogDesign && isWhiteBackground();
  const { search: catalogSearch, collapsed: searchCollapsed, sync: syncCatalogScroll, follow: followSearch, chipsHost } = useFloatingSearch(root, inList);

  const onCatalogScroll = (event: UIEvent<HTMLDivElement>) => {
    const page = event.target;
    if (!(page instanceof HTMLElement) || !page.matches('.library-page__page:not([inert] *)')) return;
    syncCatalogScroll(page);
  };
  const shown = dragIndex ?? index;
  // Соседние разделы нижней панели («Задания», «Диагностика», «Диалоги»): с последнего чипса влево — в следующий, с первого вправо — в
  // предыдущий (перед заданиями раздела нет). По списку это делает пейджер, по самим чипсам — жесты ниже
  const nextTab = kind === 'task' ? 'tests' : 'messages';
  const prevTab = kind === 'test' ? 'tasks' : null;
  const atStart = useRef(true);
  const atEnd = useRef(false);
  atStart.current = index === 0;
  atEnd.current = index === sections.length - 1;
  useChipsDrag(root);
  const onChips = (origin: Element) => Boolean(chatLike) && Boolean(origin.closest('.screen-header__chips'));
  useTabSwipe(root, 'left', nextTab, (o) => onChips(o) && atEnd.current);
  useTabSwipe(root, 'right', 'tasks', (o) => prevTab !== null && onChips(o) && atStart.current);

  // Фильтры поиска не меняют списки под ним. Не перерисовываем все папки при каждом выборе.
  const tokens = useMemo(() => filterTokens(catalog, filters), [catalog, filters]);
  const searchTokens = useMemo(() => filterTokens(catalog, view.filters), [catalog, view.filters]);
  const previousFilters = useRef({ query, tokens });
  const animateFilterRemoval = !catalogDesign && previousFilters.current.query === query &&
    previousFilters.current.tokens.some((old) => !tokens.some((token) => token.key === old.key));
  useLayoutEffect(() => {
    previousFilters.current = { query, tokens };
  }, [query, tokens]);

  const open = useCallback(
    (item: LibraryItem, origin: HTMLElement) => {
      recordVisit(kind, item.id, recent);
      onOpen?.(item, origin);
    },
    [kind, onOpen, recent],
  );

  const byItem = useMemo(() => new Map(items.map((t) => [t.id, t] as const)), [items]);
  const sel = useLibrarySelection({
    kind,
    scope,
    byId: byItem,
    searching,
    favoritesOnly: section === FAVORITES,
    favorites,
    pinned,
    onSetFavorites,
    onSetPinned,
    say,
    canSend: (item) => kind === 'test' || Boolean(taskSettings(item)),
  });
  useLayoutEffect(() => {
    if (catalogDesign) syncCatalogScroll(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > .library-page__page') ?? null);
  }, [catalogDesign, order, resetKey, layout, sel.selecting, syncCatalogScroll]);
  // Пока идёт выбор, нажатие на строку выделяет её, а не открывает
  const tap = useCallback(
    (item: LibraryItem, origin: HTMLElement) => {
      if (!sel.selecting) open(item, origin);
      else sel.toggle(item);
    },
    [sel.selecting, sel.toggle, open],
  );

  const relax = useCallback(
    (r: Relaxation) => {
      if (r.type === 'option') toggleOption(kind, r.facet, r.option);
      else if (r.type === 'filters') clearFilters(kind);
      // «Не только избранное», «не только недавнее» и «во всех» — один и тот же выход: на «Все»
      else if (r.type === 'mark' || r.type === 'scope') setSection('all');
      else setQuery(kind, '');
    },
    [kind],
  );

  const openSearch = useCallback(() => {
    stopFolderEdit();
    setExpanded(null);
    setSearching(true);
    setShowAll(false);
  }, [setSearching]);
  const pages = useMemo(
    () =>
      sections.map((id, i) => ({
        key: id,
        node: (
          <LibraryList
            searchRow={inList && <>
              {!searching && (
                <div className={i === index ? 'list-search catalog-search' : 'list-search'}>
                  <SearchField value="" placeholder={searchPlaceholder} onFocus={openSearch}
                    onChange={value => setQuery(kind, value)} />
                </div>
              )}
              <div className="sticky-tabs" data-no-page-swipe />
            </>}
            section={id}
            scrollPositions={scrollPositions.current}
            catalog={catalog}
            ctx={{ scope: bases[i], everything, marks: marksOf(id), favorites, recent }}
            listing={listings[i]}
            query={q}
            typed={query}
            noun={labels.noun}
            everywhere={labels.everywhere}
            empty={emptyText(marksOf(id), wholeCatalog(id), kind === 'task')}
            tokens={tokens}
            resetKey={resetKey}
            pinned={pinned}
            selected={sel.ids}
            onHold={sel.toggle}
            onOpen={tap}
            onRelax={relax}
            onResetFilters={() => clearFilters(kind)}
            onSetFavorites={onSetFavorites}
            selecting={sel.selecting}
            catalogLayout={layout}
            descriptions={descriptions}
            animateFilterRemoval={animateFilterRemoval}
          />
        ),
      })),
    [inList, searching, index, searchPlaceholder, openSearch, sections, catalog, bases, everything, listings, q, query, labels, favorites, recent, tokens, resetKey, tap, relax, kind, pinned, sel.ids, sel.toggle, sel.selecting, catalogDesign, layout, descriptions, animateFilterRemoval, onSetFavorites],
  );

  const onDrag = useCallback(
    (position: number | null) => {
      setDragIndex(position === null ? null : Math.round(Math.min(sections.length - 1, Math.max(0, position))));
    },
    [sections.length],
  );

  // Цвет чипсов идёт за положением страниц
  const onPosition = useCallback((position: number, via?: PositionVia) => {
    if (catalogDesign) followSearch('.library-page__body .swipe-pager__track', position, via);
    const row = catalogChips.current ?? root.current?.querySelector<HTMLElement>('.screen-header__chips');
    if (!row) return;
    followChips(row.querySelectorAll<HTMLElement>(SECTION_CHIP), position, via);
    centerChips(row, position, SECTION_CHIP, via, catalogDesign);
  }, [catalogDesign, followSearch]);

  // Чипс раздела: пока что-то ищут, пустые разделы бледнеют, а число находок слышно в подписи.
  // Долгое нажатие открывает меню раздела.
  const chip = (id: Section, label: string) => {
    const i = sections.indexOf(id);
    const count = listings[i]?.ids.length ?? 0;
    return {
      follow: true,
      // В стиле «Диалогов» чипсы — отдельные капсулы с зазором 8, а не склеенная лента
      split: !chatLike,
      tone: chatLike ? ('chat' as const) : kind,
      active: sections[shown] === id,
      onClick: () => setSection(id),
      onLongPress: (el: HTMLElement) => folderMenu.open(id, el),
      ariaLabel: narrowed ? `${label}: найдено ${count}` : id === 'all' ? label : undefined,
      className: narrowed && count === 0 ? 'chip--dim' : undefined,
    };
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && expanded) {
      e.preventDefault();
      setExpanded(null);
    } else if (!inList) {
      if (e.key === 'Enter') input.current?.blur();
      if (e.key === 'Escape') {
        if (lightSearch) e.preventDefault();
        if (view.query) setQuery(kind, '');
        else closeSearch();
      }
    }
  };

  // Если выбрано много фильтров, «Показать» должно довести до самих заданий.
  // После применения листа новый набор чипсов появится в следующем кадре.
  const revealSearchContent = () => {
    requestAnimationFrame(() => {
      const list = root.current?.querySelector<HTMLElement>('.hub-results:not([inert] *)');
      if (!list) return;
      const picked = list.querySelector<HTMLElement>('.library-picked');
      const top = picked && picked.offsetHeight > list.clientHeight / 2
        ? picked.offsetHeight + parseFloat(getComputedStyle(picked).marginBottom) : 0;
      list.scrollTo({ top, behavior: reducedMotion() ? 'instant' : 'smooth' });
    });
  };
  const expandFilter = (id: string | null) => {
    input.current?.blur();
    setExpanded(id);
    if (id) revealSearchContent();
  };
  const closeOptions = useCallback(() => setExpanded(null), []);
  const showResults = () => {
    setExpanded(null);
    input.current?.blur();
    setShowAll(!view.query.trim() && !activeCount);
    if (lightSearch) return revealSearchContent();
    const list = root.current?.querySelector<HTMLElement>('.hub-results:not([inert] *)');
    if (list) list.scrollTop = list.querySelector('.hub-filters')?.clientHeight ?? 0;
  };
  const searchEntry = (id: string) => {
    const item = byItem.get(id)!;
    return { id, name: item.title, image: materialAvatar(item) };
  };
  const pager = tabs ? {
    label: kind === 'task' ? 'Психологические подходы' : 'Время прохождения',
    index: tabs.index,
    editing: !!expanded,
    onSelect: (i: number) => {
      setExpanded(null);
      setFilters(kind, forSearchTab(kind, view.filters, tabs.pages[i].id));
    },
    pages: tabs.pages.map(({ id, label, ids, filters }, i) => ({
      id, label, entries: ids.map(searchEntry), filtered: countFilters(filters) > 0,
      tools: <QuickFilters catalog={catalog} scope={everything} tokens={filterTokens(catalog, filters)}
        view={{ query: searchQuery, filters, sort: SORT }}
        expanded={i === tabs.index ? expanded : null} onExpand={expandFilter} />,
    })),
  } : undefined;
  const openFilters = () => {
    input.current?.blur();
    setExpanded(null);
    setSheet('filters');
  };
  const filterButton = (
    <button type="button" className={`screen-header__action library-page__tile${activeCount ? ' library-page__tile--on' : ''}`}
      aria-label={activeCount ? `Фильтры: выбрано ${activeCount}` : 'Фильтры'} aria-haspopup="dialog" onClick={openFilters}>
      <IconSliders aria-hidden="true" />
      {activeCount > 0 && <span className="library-page__tile-badge"><Badge count={activeCount} /></span>}
    </button>
  );
  const chipNodes = (
    <>
      {liveSections.map((id) => {
        const folder = folders.find((item) => item.id === id);
        const { name, color, ink } = folder ?? getFolder(scope, id) ?? {};
        const label = name ?? (id === 'all' ? 'Все' : 'Избранное');
        return (
          <Chip key={id} {...chip(id, id === 'all' && label === 'Все' ? labels.all : label)} folder={{ scope, id, removable: Boolean(folder) }} paint={{ color, ink }}>
            {label}
          </Chip>
        );
      })}
    </>
  );

  // В покое подвижная заливка стоит под выбранным чипсом (как в «Диалогах»)
  const keptOrder = useRef('');
  useLayoutEffect(() => {
    if (!chatLike) return;
    const row = root.current?.querySelector<HTMLElement>('.screen-header__chips');
    if (!row) return;
    const place = () => {
      const chips = Array.from(row.querySelectorAll<HTMLElement>(SECTION_CHIP));
      const kept = row.querySelector<HTMLElement>(':scope > .chips-pill')?.dataset.weights?.split(',').map(Number);
      const at = liveOrder.split('|').indexOf(sections[index]);
      placePill(chips, kept && kept.length === chips.length && liveOrder === keptOrder.current ? kept : chips.map((_, i) => (i === at ? 1 : 0)));
      keptOrder.current = liveOrder;
    };
    place();
    // При повороте экрана и переименовании возвращаем за край только скрытую часть.
    const watch = new ResizeObserver(() => {
      place();
      if (editing || row.querySelector('[data-moving]')) return;
      const active = row.querySelector<HTMLElement>('.chip--active');
      if (!active || !row.clientWidth) return;
      const left = active.offsetLeft;
      const right = left + active.offsetWidth;
      if (left < row.scrollLeft || active.offsetWidth > row.clientWidth) row.scrollLeft = left;
      else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth;
    });
    watch.observe(row);
    row.querySelectorAll('.chip').forEach((c) => watch.observe(c));
    void document.fonts?.ready.then(place);
    return () => watch.disconnect();
  }, [chatLike, index, order, liveOrder, searching, tokens, folders, editing]);

  return (
    <section ref={root} data-catalog={scope} data-library-search={lightSearch && searching ? kind : undefined} data-collections className={chatLike ? 'library-page messages catalog-library' : 'library-page'} data-selecting={chatLike && sel.selecting ? '' : undefined} data-searching={chatLike && searching ? '' : undefined}>
      {lightSearch && searching && <TestWallpaper testId="library-search" />}
      {chatLike ? (
        <ChatsHeader
          chipsHost={chipsHost}
          heading={title}
          scope={scope}
          chipsLabel={kind === 'task' ? 'Подборки заданий' : 'Подборки тестов'}
          chipsRef={catalogChips}
          inlineSearch={
            <div ref={catalogSearch} className={inList && !searching ? 'floating-search' : 'catalog-search floating-search'} {...({ inert: searchCollapsed && !searching ? '' : undefined } as object)}>
              {(!inList || searching) && <SearchField
                value={view.query}
                onChange={(value) => {
                  if (lightSearch) {
                    setExpanded(null);
                    setShowAll(false);
                  }
                  setQuery(kind, value);
                }}
                placeholder={searchPlaceholder}
                hints={lightSearch && searching && !activeCount ? SEARCH_HINTS[kind] : undefined}
                onClear={() => setQuery(kind, '')}
                inputRef={input}
                onFocus={() => {
                  // Повторное касание поля только открывает клавиатуру.
                  if (lightSearch && searching) return;
                  openSearch();
                }}
                onDismiss={searching ? closeSearch : undefined}
                onKeyDown={onKeyDown}
              />}
            </div>
          }
          chips={chipNodes}
          selection={sel.header()}
        />
      ) : (
        <ScreenHeader
        title={title}
        searchValue={view.query}
        onSearchChange={(value) => setQuery(kind, value)}
        searchPlaceholder={searchPlaceholder}
        onSearchClear={() => setQuery(kind, '')}
        searchInputRef={input}
        onSearchKeyDown={onKeyDown}
        searchAside={filterButton}
        chipsLabel={labels.filters}
        chips={chipNodes}
      />
      )}

      {catalogDesign && searching && (
        <SearchHub onClose={lightSearch && expanded ? closeOptions : closeSearch} scope={kind} query={searchQuery} initial={recent}
          entries={pager?.pages[0].entries ?? matches.map(searchEntry)}
          pager={pager} keyboardOverlay={lightSearch}
          emptyRecent={lightSearch ? { title: 'Здесь ничего нет', text: 'Откройте любой материал, чтобы сохранить его здесь' } : undefined}
          removalDock={lightSearch ? (remove, cancel) => <RemovalDock onConfirm={remove} onClose={cancel} /> : undefined}
          renderRow={lightSearch ? (id, onOpen, selection) => {
            const item = byItem.get(id)!;
            return <LibrarySearchRow key={id} item={item} note={searchNote(kind, item)} search={results?.search}
              favorite={favorites.has(id)} onFavorite={() => {
                if (section === FAVORITES && favorites.has(id) && sel.ids.includes(id)) sel.toggle(item);
                onSetFavorites([id], !favorites.has(id));
              }}
              onOpen={onOpen} selection={selection} />;
          } : undefined}
          resultsLabel={lightSearch ? 'Найдено' : undefined}
          emptyText={lightSearch ? 'Вероятно, материал ещё не добавлен или произошла ошибка в запросе' : undefined}
          notice={lightSearch && <SearchNotice search={results?.search} />}
          tools={!lightSearch && <SearchFilters catalog={catalog} matches={matches} tokens={searchTokens} />}
          topics={<SearchTopics catalog={catalog} taskCovers={lightSearch && kind === 'task'} />}
          filterKey={searchTokens.filter((t) => !pager || t.facet !== searchTabFacet[kind]).map((t) => t.key).join('|')}
          showAll={showAll}
          dock={!sheet && (
            <FilterDock total={matches.length} noun={labels.noun} canReset={activeCount > 0}
              onFilter={openFilters} onLeave={closeSearch} onShow={showResults}
              onDone={expanded ? () => expandFilter(null) : undefined}
              onReset={() => { clearFilters(kind); setExpanded(null); setShowAll(false); }}
            />
          )}
          onOpen={(id, origin) => open(byItem.get(id)!, origin)}
        />
      )}
      <div className="library-page__body" onScrollCapture={catalogDesign ? onCatalogScroll : undefined}>
        <SwipePager key={order} index={index} pages={pages} onIndexChange={(i) => setSection(sections[i])} onPosition={onPosition} onDrag={onDrag} onEdgeSwipe={chatLike ? (d) => (d > 0 ? switchTab(nextTab, 'slide-next') : prevTab && switchTab(prevTab, 'slide-prev')) : undefined} />
      </div>

      {sheet === 'filters' && (
        <FilterSheet
          confirmWithCheck={lightSearch}
          catalog={catalog}
          view={{ query: view.query, filters: view.filters, sort: SORT }}
          scope={catalogDesign ? everything : scopes[index]}
          favorites={favorites}
          noun={labels.noun}
          onApply={(next) => {
            setFilters(kind, next);
            if (lightSearch) revealSearchContent();
            setShowAll(!view.query.trim() && !countFilters(next));
          }}
          onLeave={() => { setSheet(null); closeSearch(); }}
          onClose={() => setSheet(null)}
        />
      )}
      {folderMenu.node}
      {chatLike && sel.send()}
      {toast && !searching && <Toast text={toast} />}
    </section>
  );
}
