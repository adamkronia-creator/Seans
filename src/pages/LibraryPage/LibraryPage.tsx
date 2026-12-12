import { guardBack } from '../../router';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { IconClock, IconClose } from '../../components/ChatParts/ChatIcons';
import { Badge } from '../../components/Badge/Badge';
import { Chip } from '../../components/Chip/Chip';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { IconFavorites, IconScaleProfile, IconTabLibrary, IconTabTests, IconTotalScore } from '../../components/icons';
import IconTaskDiary from '../../assets/icons/solar/notebook.svg?react';
import IconTaskSteps from '../../assets/icons/solar/list-ordered.svg?react';
import IconTaskShort from '../../assets/icons/solar/pen-new-round.svg?react';
import IconQuestionCount from '../../assets/icons/solar/checklist-minimalistic.svg?react';
import { useFolderMenu } from '../../components/FolderMenu/useFolderMenu';
import { EmptyResults, type EmptyAction } from '../../components/LibraryFilters/EmptyResults';
import { IconSliders } from '../../components/LibraryFilters/FilterIcons';
import { FilterSheet } from '../../components/LibraryFilters/FilterSheet';
import { ResultsBar, type FilterToken } from '../../components/LibraryFilters/ResultsBar';
import { SuggestPanel, type QuickPick } from '../../components/LibraryFilters/SuggestPanel';
import { LibraryCard } from '../../components/LibraryCard/LibraryCard';
import { SearchField } from '../../components/SearchField/SearchField';
import { ScreenHeader } from '../../components/ScreenHeader/ScreenHeader';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { recentIds, useClientData } from '../../data/clientStore';
import { useFolderEditing, useFrozenWhile } from '../../data/folderEdit';
import { useFolderSections, useFolders } from '../../data/folders';
import type { LibraryItem } from '../../data/library';
import { TASK_META, taskApproachLabel, type Kind } from '../../data/libraryMeta';
import {
  catalogOf,
  countFilters,
  hasMarks,
  listIds,
  markedScope,
  NO_MARKS,
  quickPicks,
  taskQuickPicks,
  withTaskVariants,
  relaxations,
  type Catalog,
  type Listing,
  type Marks,
  type Relaxation,
  type ScopeContext,
  type ViewQuery,
} from '../../data/libraryQuery';
import { clearFilters, clearHistory, forgetQuery, readLibraryView, rememberQuery, setFilters, setQuery, toggleOption, useLibraryView } from '../../data/libraryView';
import { plural } from '../../data/taskValues';
import { centerChips } from '../../utils/centerChips';
import { useFloatingSearch } from '../../utils/floatingRow';
import { useListMotion } from '../../utils/listMotion';
import { followChips, placePill, type PositionVia } from '../../utils/followChips';
import { switchTab, useChipsDrag, useTabSwipe } from '../../utils/tabNav';
import { findLibraryTask } from '../../data/library';
import { useTaskVariants } from '../../data/taskVariants';
import { PreviewSheet } from '../../components/TestSettings/SendSheet';
import { TaskPreview } from '../../components/TestSettings/TaskPreview';
import { TASK_DEADLINES, taskSettings } from '../../data/taskSettings';
import { testCardDescription, testSettings } from '../../data/testSettings';
import { ChatsHeader } from '../MessagesPage/ChatsHeader';
import { useLibrarySelection } from './LibrarySelection';
import '../MessagesPage/MessagesPage.css';
import { normalize } from '../../utils/ruText';
import './LibraryPage.css';
import './LibraryPage.pm.css';
import { CatalogLayoutSwitch, type CatalogLayout } from './CatalogLayoutSwitch';
import '../../components/TestSettings/TaskHeader.css';
import './Catalog.css';

const TASK_FORMAT_ICONS = { diary: IconTaskDiary, steps: IconTaskSteps, short: IconTaskShort };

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
  labels: { all: string; filters: string; emptyRecent: string; noun: Noun; everywhere: string };
}

/** 'all', 'favorites', 'recent' или номер папки */
type Section = string;

const FAVORITES = 'favorites';
const RECENT = 'recent';
// У кнопки «Фильтры» нет своей страницы, хотя она находится в том же ряду.
const SECTION_CHIP = ':scope > .chip[aria-pressed]';

/** Порядок выдачи один: по порядку раздела, а при поиске по совпадению (переключателя порядка в интерфейсе нет) */
const SORT: ViewQuery['sort'] = 'auto';

/** «Избранное» и «Недавнее» — отборы поверх всего каталога: те же отметки, что работают в движке поиска, только теперь это страницы ряда */
const ONLY_FAVORITES: Marks = { favorites: true, recent: false };
const ONLY_RECENT: Marks = { favorites: false, recent: true };
const marksOf = (id: Section): Marks => (id === FAVORITES ? ONLY_FAVORITES : id === RECENT ? ONLY_RECENT : NO_MARKS);

/** Раздел охватывает весь каталог: «Все» и отборы «Избранное» и «Недавнее» (у папки только то, что в неё выбрано) */
const wholeCatalog = (id: Section) => id === 'all' || id === FAVORITES || id === RECENT;

/** Что написано там, где нет ничего и нет ни запроса, ни фильтров: зависит от раздела (заголовок и пояснение) */
function emptyText(marks: Marks, whole: boolean, recent: string): { title: string; text: string } {
  if (marks.favorites) return { title: 'В избранном пусто', text: 'Отмечайте сердечком нужные материалы — они появятся здесь.' };
  if (marks.recent) return { title: 'Пока пусто', text: `${recent}.` };
  return whole
    ? { title: 'Пока пусто', text: 'Материалов здесь пока нет.' }
    : { title: 'Папка пуста', text: 'Чтобы добавить, удерживайте название папки и выберите «Настроить».' };
}

/** Где искали в «Избранном» и «Недавнем»: «Среди избранного по запросу «…» ничего нет» */
const whereText = (m: Marks) => (m.favorites ? 'Среди избранного' : m.recent ? 'Среди недавних' : '');

/** Порция карточек: длинный каталог показывается по мере прокрутки, а не весь сразу */
const STEP = 30;

interface ListProps {
  catalog: Catalog;
  /** Раздел страницы без отметок, весь каталог, отметка страницы («Избранное» или «Недавнее»): по ним считаются подсказки для пустой выдачи */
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
  onSetFavorites?: LibraryPageProps['onSetFavorites'];
  selecting: boolean;
  catalogLayout?: CatalogLayout;
  animateFilterRemoval: boolean;
}

/** Страница пейджера: выбранные фильтры и пояснения над карточками, карточки или пустая выдача; у каждой страницы своя прокрутка */
function LibraryList(p: ListProps) {
  const [previewId, setPreviewId] = useState<string>();
  const preview = previewId ? findLibraryTask(previewId) : undefined;
  const data = preview && taskSettings(preview);
  const closePreview = () => setPreviewId(undefined);
  const { catalog, listing, ctx } = p;
  const scroller = useRef<HTMLDivElement>(null);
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

  useListMotion(rows, {
    attr: 'data-item', view: p.resetKey, enter: p.animateFilterRemoval, leave: true, animateViewChange: p.animateFilterRemoval,
  });

  const search = listing.search;
  const notes: string[] = [];
  if (search?.fixes.length) notes.push(search.fixes.map((f) => `Показано для «${f.to}» вместо «${f.from}»`).join('; '));
  if (search?.partial && total > 0) notes.push('Совпали не все слова запроса: показано, что подходит хотя бы по части');

  const describe = (n: number) => `${n} ${plural(n, p.noun)}`;
  const marked = hasMarks(ctx.marks);
  const setFavorites = p.onSetFavorites;
  const illustratedTests = catalog.kind === 'test' && p.catalogLayout === 'cards';

  const cards = (
    <ul ref={rows} className={`library-page__list${p.catalogLayout === 'cards' ? ' library-page__list--cards catalog-cards' : ''}${illustratedTests ? ' library-page__list--test-cards' : ''}`}>
      {listing.ids.slice(0, shown).map((id) => {
        const entry = catalog.byId.get(id);
        if (!entry) return null;
        const hit = search?.hits.get(id);
        const [min, max] = entry.d.minutes ?? [];
        const taskMeta = catalog.kind === 'task' ? TASK_META[id] : undefined;
        const duration = catalog.kind === 'task'
          ? taskMeta?.duration
          : min === undefined ? undefined : `${min === max ? min : `${min}–${max}`} мин`;
        const questions = illustratedTests ? testSettings(entry.item).questions : undefined;
        const ResultIcon = entry.d.facets.result?.includes('profile') ? IconScaleProfile : IconTotalScore;
        const FormatIcon = taskMeta ? TASK_FORMAT_ICONS[taskMeta.shape] : ResultIcon;
        const format = entry.d.format;
        const facts = p.catalogLayout === 'cards' && (duration || questions !== undefined || format) ? (
          <span className="lib-card__fact-list">
            {duration && <span><IconClock aria-hidden="true" />{duration}</span>}
            {' '}
            {questions !== undefined && (
              <span>
                <IconQuestionCount aria-hidden="true" />
                {questions} {plural(questions, ['вопрос', 'вопроса', 'вопросов'])}
              </span>
            )}
            {' '}
            {format && <span><FormatIcon aria-hidden="true" />{format}</span>}
          </span>
        ) : !p.catalogLayout ? entry.d.line.join(' · ') || undefined : undefined;
        const favorite = ctx.favorites.has(id);
        const why = hit ? (hit.via ? `Близко по смыслу: ${hit.via}` : hit.visible ? undefined : `${hit.fieldLabel}: ${hit.text}`) : undefined;
        return (
          <LibraryCard
            key={id}
            test={entry.item}
            cover={p.catalogLayout === 'cards' ? entry.item.catalogCover : undefined}
            coverBadge={catalog.kind === 'task' ? taskApproachLabel(id) : entry.item.abbr}
            description={illustratedTests ? testCardDescription(id) : undefined}
            favorite={favorite}
            favoriteOnAvatar={catalog.kind !== 'task' && p.catalogLayout === 'list'}
            onPreview={catalog.kind === 'task' ? () => setPreviewId(id) : undefined}
            hasVariant={entry.d.facets.authorship?.includes('custom')}
            onFavoriteChange={setFavorites ? (on) => setFavorites([id], on) : undefined}
            selecting={p.selecting}
            onClick={p.onOpen}
            facts={facts}
            why={why}
            marks={search?.words}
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
    empty = <EmptyState icon={ctx.marks.favorites ? <IconFavorites /> : ctx.marks.recent ? <IconTabLibrary /> : <IconTabTests />} title={p.empty.title} text={p.empty.text} />;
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
    <div ref={scroller} className="library-page__page" data-filter-removal={p.animateFilterRemoval ? '' : undefined}>
      {(ctx.scope.length > 0 || marked) && <ResultsBar tokens={p.tokens} onResetFilters={p.onResetFilters} notes={notes} />}
      {(total > 0 || p.catalogLayout) && cards}
      {empty}
      {preview && data && (
        <PreviewSheet title={preview.title} onClose={closePreview}>
          <TaskPreview task={preview} data={data} form={data.formCount ? '1' : data.defaultForm || data.forms?.[0] || ''}
            options={{ comment: true, state: true, examples: true }} deadline={TASK_DEADLINES[0]}
            message={data.message ?? ''} permanent={data.formCount ? { days: 7 } : undefined} onClose={closePreview} />
        </PreviewSheet>
      )}
      {shown < total && <div ref={more} className="library-page__more" aria-hidden="true" />}
    </div>
  );
}

/**
 * Библиотека для психолога: все тесты (или задания) приложения. Интерфейс общий,
 * потому что разделы «Диагностика» и «Задания» устроены одинаково.
 *
 * Разделы — страницы пейджера: «Все», «Избранное», «Недавнее» (то, что недавно присылали клиентам) и папки. Список можно листать пальцем,
 * а чипсы идут следом: выбранный выходит из капсулы отдельной плашкой (Chip.css, split). Долгое нажатие на «Все» и на папку открывает меню (useFolderMenu).
 * Поверх любого раздела работают поиск по словам и фильтры (лист «Фильтры»); выбранные фильтры и пояснения к выдаче стоят над списком.
 * Состояние лежит в libraryView.ts, поэтому после открытия теста запрос и фильтры на месте.
 */
export function LibraryPage({ kind, title, searchPlaceholder, items, favorites, pinned, onSetFavorites, onSetPinned, onOpen, labels, chatLike }: LibraryPageProps) {
  const catalogDesign = Boolean(chatLike);
  const [layout, setLayout] = useState<CatalogLayout>('cards');
  const [section, setSection] = useState<Section>('all');
  // Пока страницы ведёт палец, чипс подсвечивает ту, что ближе к положению; отпустили — выбранный раздел
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | 'filters'>(null);
  const [focused, setFocused] = useState(false);

  const [toast, say] = useToast();
  const [searching, setSearching] = useState(() => readLibraryView(kind).query !== '');
  // Системная «назад» закрывает поиск, а не уводит с вкладки
  useEffect(() => {
    if (!searching) return;
    return guardBack(() => {
      setQuery(kind, '');
      setSearching(false);
      input.current?.blur();
    });
  }, [searching, kind]);
  const client = useClientData();
  const view = useLibraryView(kind);
  const scope = kind === 'test' ? 'tests' : 'tasks';
  const folders = useFolders(scope);
  // Пока чипсы переставляют, страницы пейджера стоят в прежнем порядке (см. useFrozenWhile); чипсы показывают живой порядок
  const liveSections = useFolderSections(scope);
  const sections = useFrozenWhile(useFolderEditing(scope), liveSections);
  const folderMenu = useFolderMenu(scope);
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const catalogChips = useRef<HTMLDivElement>(null);
  useListMotion(catalogChips, { attr: 'data-filter-key', axis: 'x', enter: false, leave: true });

  const variants = useTaskVariants();
  const catalog = useMemo(() => withTaskVariants(catalogOf(kind, items),
    new Set(variants.filter((v) => !v.deleted).map((v) => v.baseId))), [kind, items, variants]);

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
  /** Они же с учётом отметки страницы: в «Избранном» только избранное, в «Недавнем» только присланное, от самого свежего */
  const scopes = useMemo(() => bases.map((base, i) => markedScope(base, marksOf(sections[i]), favorites, recent)), [bases, sections, favorites, recent]);

  // Пока человек печатает, список догоняет с небольшим запозданием, а поле остаётся отзывчивым
  const query = useDeferredValue(view.query);
  const q = useMemo<ViewQuery>(() => ({ query, filters: view.filters, sort: SORT }), [query, view.filters]);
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
  const narrowed = normalize(query) !== '' || countFilters(view.filters) > 0;
  const activeCount = countFilters(view.filters);
  const resetKey = `${query}|${JSON.stringify(view.filters)}`;

  const index = Math.max(0, sections.indexOf(section));
  const picks = useMemo<QuickPick[]>(() => kind === 'task'
    ? taskQuickPicks(catalog, scopes[index], view.filters)
    : quickPicks(catalog), [kind, catalog, scopes, index, view.filters]);
  const { search: catalogSearch, collapsed: searchCollapsed, sync: syncCatalogScroll } = useFloatingSearch(root);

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

  const tokens = useMemo<FilterToken[]>(
    () =>
      catalog.facets.flatMap((facet) =>
        (view.filters[facet.id] ?? []).map((option) => ({
          key: `${facet.id}:${option}`,
          label: facet.options.find((o) => o.id === option)?.label ?? option,
          group: facet.label,
          onRemove: () => toggleOption(kind, facet.id, option),
        })),
      ),
    [catalog, view.filters, kind],
  );
  const previousFilters = useRef({ query, tokens });
  const animateFilterRemoval = catalogDesign && previousFilters.current.query === query &&
    previousFilters.current.tokens.some((old) => !tokens.some((token) => token.key === old.key));
  useLayoutEffect(() => {
    previousFilters.current = { query, tokens };
  }, [query, tokens]);

  const open = useCallback(
    (item: LibraryItem, origin: HTMLElement) => {
      // Запрос читается в момент нажатия: обработчики карточек не пересоздаются при каждой букве
      rememberQuery(kind, readLibraryView(kind).query);
      onOpen?.(item, origin);
    },
    [kind, onOpen],
  );

  const byItem = useMemo(() => new Map(items.map((t) => [t.id, t] as const)), [items]);
  const sel = useLibrarySelection({
    kind,
    scope,
    byId: byItem,
    favorites,
    pinned,
    onSetFavorites,
    onSetPinned,
    say,
    canSend: (item) => kind === 'test' || Boolean(taskSettings(item)),
  });
  useLayoutEffect(() => {
    if (catalogDesign) syncCatalogScroll(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > .library-page__page') ?? null);
  }, [catalogDesign, index, order, resetKey, layout, sel.selecting, syncCatalogScroll]);
  // Пока идёт выбор, нажатие на строку выделяет её, а не открывает
  const tap = useCallback(
    (item: LibraryItem, origin: HTMLElement) => {
      if (sel.justHeld()) return;
      if (!sel.selecting) open(item, origin);
      else sel.toggle(item);
    },
    [sel.selecting, sel.toggle, sel.justHeld, open],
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

  const pages = useMemo(
    () =>
      sections.map((id, i) => ({
        key: id,
        node: (
          <LibraryList
            catalog={catalog}
            ctx={{ scope: bases[i], everything, marks: marksOf(id), favorites, recent }}
            listing={listings[i]}
            query={q}
            typed={query}
            noun={labels.noun}
            everywhere={labels.everywhere}
            empty={emptyText(marksOf(id), wholeCatalog(id), labels.emptyRecent)}
            tokens={catalogDesign ? [] : tokens}
            resetKey={resetKey}
            pinned={pinned}
            selected={sel.ids}
            onHold={sel.hold}
            onOpen={tap}
            onRelax={relax}
            onResetFilters={() => clearFilters(kind)}
            onSetFavorites={catalogDesign ? onSetFavorites : undefined}
            selecting={sel.selecting}
            catalogLayout={catalogDesign ? layout : undefined}
            animateFilterRemoval={animateFilterRemoval}
          />
        ),
      })),
    [sections, catalog, bases, everything, listings, q, query, labels, favorites, recent, tokens, resetKey, tap, relax, kind, pinned, sel.ids, sel.hold, sel.selecting, catalogDesign, layout, animateFilterRemoval, onSetFavorites],
  );

  const onDrag = useCallback(
    (position: number | null) => {
      setDragIndex(position === null ? null : Math.round(Math.min(sections.length - 1, Math.max(0, position))));
    },
    [sections.length],
  );

  // Цвет чипсов идёт за положением страниц
  const onPosition = useCallback((position: number, via?: PositionVia) => {
    const row = root.current?.querySelector<HTMLElement>('.screen-header__chips');
    if (!row) return;
    followChips(row.querySelectorAll<HTMLElement>(SECTION_CHIP), position, via);
    centerChips(row, position, SECTION_CHIP, via, catalogDesign);
  }, [catalogDesign]);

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
    if (e.key === 'Enter') {
      rememberQuery(kind, view.query);
      input.current?.blur();
    } else if (e.key === 'Escape') {
      if (view.query) setQuery(kind, '');
      else input.current?.blur();
    }
  };

  const showSuggest = focused && view.query === '' && (view.history.length > 0 || picks.length > 0);
  const applyPick = (pick: QuickPick) => {
    if (!(view.filters[pick.facet] ?? []).includes(pick.option)) toggleOption(kind, pick.facet, pick.option);
    input.current?.blur();
  };

  const filterButton = (
    <button
      type="button"
      className={catalogDesign ? 'catalog-filter-open'
        : `${chatLike ? 'chats-header__action' : 'screen-header__action'} library-page__tile${activeCount ? ' library-page__tile--on' : ''}`}
      aria-label={activeCount ? `Фильтры: выбрано ${activeCount}` : 'Фильтры'}
      aria-haspopup="dialog"
      onClick={() => setSheet('filters')}
    >
      <IconSliders aria-hidden="true" />
      {catalogDesign && 'Фильтры'}
      {catalogDesign ? (
        <span className="catalog-filter-count" aria-hidden="true">
          <span><Badge count={activeCount} variant="inverse" showZero /></span>
        </span>
      ) : activeCount > 0 && (
        <span className="library-page__tile-badge">
          <Badge count={activeCount} />
        </span>
      )}
    </button>
  );
  const chipNodes = (
    <>
      {catalogDesign && (
        <span className="chip chip--follow catalog-filter-chip catalog-filter-toggle" data-filtered={activeCount > 0 ? '' : undefined}>
          {filterButton}
          {activeCount > 0 && (
            <button type="button" className="catalog-filter-reset" aria-label="Сбросить все фильтры" onClick={() => clearFilters(kind)}>
              <IconClose />
            </button>
          )}
        </span>
      )}
      {catalogDesign && tokens.map((token) => (
        <button key={token.key} type="button" className="chip chip--follow catalog-filter-chip"
          data-filtered="" data-filter-key={token.key} aria-label={`Убрать фильтр: ${token.group} — ${token.label}`} onClick={token.onRemove}>
          {token.label}
          <IconClose />
        </button>
      ))}
      {liveSections.map((id) => {
        const folder = folders.find((item) => item.id === id);
        const { name, color, ink, badge } = folder ?? {};
        const label = name ?? (id === 'all' ? 'Все' : id === FAVORITES ? 'Избранное' : catalogDesign ? 'Недавние' : 'Недавнее');
        return (
          <Chip key={id} {...chip(id, id === 'all' ? labels.all : label)} folder={{ scope, id, removable: Boolean(folder) }} paint={{ color, ink, badge }}>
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
    const watch = new ResizeObserver(place);
    watch.observe(row);
    row.querySelectorAll('.chip').forEach((c) => watch.observe(c));
    void document.fonts?.ready.then(place);
    return () => watch.disconnect();
  }, [chatLike, index, order, liveOrder, searching, tokens]);

  const suggestions = showSuggest && (
    <SuggestPanel
      grouped={kind === 'task'}
      history={view.history}
      picks={picks}
      onCancel={() => input.current?.blur()}
      onHistory={(h) => {
        setQuery(kind, h);
        rememberQuery(kind, h);
        input.current?.blur();
      }}
      onForget={(h) => forgetQuery(kind, h)}
      onClearHistory={() => clearHistory(kind)}
      onPick={applyPick}
    />
  );

  return (
    <section ref={root} className={chatLike ? 'library-page messages catalog-library' : 'library-page'} data-tasks={kind === 'task' ? '' : undefined} data-selecting={chatLike && sel.selecting ? '' : undefined} data-searching={chatLike && searching ? '' : undefined}>
      {chatLike ? (
        <ChatsHeader
          searching={false}
          onSearching={setSearching}
          query={view.query}
          onQuery={(value) => setQuery(kind, value)}
          title={title}
          status={kind === 'task' ? 'Ваши задания' : 'Ваши опросники'}
          heading={title}
          placeholder={searchPlaceholder}
          chipsLabel={kind === 'task' ? 'Подборки заданий' : 'Подборки тестов'}
          chipsRef={catalogChips}
          compactTaskHeader={kind === 'task'}
          aside={<CatalogLayoutSwitch layout={layout} onLayout={setLayout} />}
          onAvatarClick={() => switchTab('profile')}
          inlineSearch={
            <div ref={catalogSearch} className="catalog-search floating-search" {...({ inert: searchCollapsed && !focused ? '' : undefined } as object)}>
              <SearchField
                value={view.query}
                onChange={(value) => setQuery(kind, value)}
                placeholder={searchPlaceholder}
                onClear={() => setQuery(kind, '')}
                inputRef={input}
                onFocus={() => {
                  setFocused(true);
                  setSearching(true);
                }}
                onBlur={() => {
                  setFocused(false);
                  if (!readLibraryView(kind).query) setSearching(false);
                }}
                onKeyDown={onKeyDown}
              />
              {suggestions}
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
        onSearchFocus={() => setFocused(true)}
        onSearchBlur={() => setFocused(false)}
        onSearchKeyDown={onKeyDown}
        searchAside={filterButton}
        chipsLabel={labels.filters}
        chips={chipNodes}
      />
      )}

      <div className="library-page__body" onScrollCapture={catalogDesign ? onCatalogScroll : undefined}>
        <SwipePager key={order} index={index} pages={pages} onIndexChange={(i) => setSection(sections[i])} onPosition={onPosition} onDrag={onDrag} onEdgeSwipe={chatLike ? (d) => (d > 0 ? switchTab(nextTab, 'slide-next') : prevTab && switchTab(prevTab, 'slide-prev')) : undefined} />
        {!catalogDesign && suggestions}
      </div>

      {sheet === 'filters' && (
        <FilterSheet
          catalog={catalog}
          view={{ query: view.query, filters: view.filters, sort: SORT }}
          scope={scopes[index]}
          favorites={favorites}
          noun={labels.noun}
          onApply={(next) => setFilters(kind, next)}
          onClose={() => setSheet(null)}
        />
      )}
      {folderMenu.node}
      {chatLike && sel.send()}
      {toast && <Toast text={toast} />}
    </section>
  );
}
