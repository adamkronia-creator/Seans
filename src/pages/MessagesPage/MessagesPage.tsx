import { useSectionSettings } from '../../data/sectionSettings';
import { openMatch } from '../../data/chatSession';
import { SearchHub, recordVisit } from '../../components/SearchField/SearchHub';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type UIEvent } from 'react';
import { createPortal } from 'react-dom';
import { presenceLabel } from '../../data/contacts';
import { latestMatchPreview, setArchivedMany, useChats } from '../../data/chatStore';
import { countText, isMember, useAllGroups } from '../../data/groups';
import { useSearchTransition } from '../../components/SearchField/useSearchTransition';
import { SearchField } from '../../components/SearchField/SearchField';
import { isWhiteBackground } from '../../utils/appearance';
import { useFloatingSearch } from '../../utils/floatingRow';
import { ChatItem } from '../../components/ChatItem/ChatItem';
import { useListMotion } from '../../utils/listMotion';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { Chip } from '../../components/Chip/Chip';
import { ChatEmpty } from '../../components/EmptyState/ChatEmpty';
import { folderPath, useFolderMenu } from '../../components/FolderMenu/useFolderMenu';
import { StoryStrip } from './StoryStrip';
import { useDialogPull } from './useDialogPull';
import { PullArchive } from './PullArchive';
import { ChatsHeader } from './ChatsHeader';
import { useChatSelection } from './ChatSelection';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { switchTab, useChipsDrag, useTabSwipe } from '../../utils/tabNav';
import type { Chat } from '../../data/chats';
import { stopFolderEdit, useFolderEditing, useFrozenWhile } from '../../data/folderEdit';
import { getFolder, unreadInFolder, useFolderSections, useFolders } from '../../data/folders';
import { guardBack, navigate } from '../../router';
import { followChips, placePill, type PositionVia } from '../../utils/followChips';
import { centerChips } from '../../utils/centerChips';
import { StoryComposer, StoryViewer } from '../../components/Stories/Stories';
import { isSeen, useStoryAuthors, type StoryAuthor } from '../../data/stories';
import './MessagesPage.css';

function searchStatus(chat: Chat, isPublic?: boolean) {
  if (chat.favorites) return 'Только для вас';
  if (chat.kind === 'channel') return isPublic ? 'Публичный канал' : 'Частный канал';
  if (chat.kind === 'group') return isPublic ? 'Открытая группа' : 'Частная группа';
  return presenceLabel(chat);
}

const CHAT_SEARCH_HINTS = ['Имя или название чата', 'Текст сообщения', 'Адрес @username'];

/** 'all' или номер папки */
type Filter = string;
type StoryOverlay = { queue: StoryAuthor[]; startId: string; origin: { x: number; y: number } };

/** Чаты одного фильтра: страница пейджера со своей прокруткой. */
const ChatList = memo(function ChatList({
  searchRow,
  withArchive,
  chats,
  onOpen,
  onMenu,
  selected,
  view,
  found,
  onOpenFound,
  folderId,
  storyAuthors,
  onOpenStory,
  onSearchEverywhere,
  onClearQuery,
}: {
  searchRow?: ReactNode;
  withArchive: boolean;
  chats: Chat[];
  /** Публичные общие чаты и каналы, в которых вас нет, под строкой поиска: нажатие открывает страницу вступления */
  found: Chat[];
  onOpenFound: (chat: Chat) => void;
  onOpen: (chat: Chat) => void;
  onMenu: (chat: Chat, row: HTMLElement) => void;
  /** Выбранные чаты (режим выбора) */
  selected: readonly string[];
  /** Что показано сейчас (поисковый запрос): пока он тот же, перестановка строк — движение, а не замена списка */
  view: string;
  folderId?: string;
  storyAuthors: ReadonlyMap<string, StoryAuthor>;
  onOpenStory?: (id: string, anchor: HTMLElement) => void;
  onSearchEverywhere: () => void;
  onClearQuery: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const favorites = chats.find((c) => c.favorites);
  const others = chats.filter((c) => !c.favorites);

  // Чат закрепили, вернули, убрали в архив или в другую папку: строки переезжают на новые места, ушедшая схлопывается на своём (utils/listMotion.ts).
  // Смена поиска заменяет набор строк целиком, поэтому двигать ничего не нужно
  useListMotion(rows, { attr: 'data-chat', view, leave: true });

  useLayoutEffect(() => {
    if (view && scroller.current) scroller.current.scrollTop = 0;
  }, [view]);

  return chats.length > 0 || found.length > 0 ? (
    <div ref={scroller} className="messages__list">
      {searchRow}
      {withArchive && <PullArchive />}
      <ul ref={rows} className="chat-list messages__rows">
        {favorites && <ChatItem chat={favorites} onClick={onOpen} />}
        {others.map((chat) => {
          const author = onOpenStory && storyAuthors.get(chat.id);
          const story = author && onOpenStory ? {
            unseen: author.stories.filter(({ id }) => !isSeen(id)).length,
            onOpen: (anchor: HTMLElement) => onOpenStory(chat.id, anchor),
          } : undefined;
          return <ChatItem key={chat.id} chat={chat} story={story} onClick={onOpen} onLongPress={onMenu} selected={selected.includes(chat.id)} />;
        })}
        {found.length > 0 && (
          <li className="messages__found" role="presentation">
            Публичные общие чаты и каналы
          </li>
        )}
        {found.map((chat) => (
          <ChatItem key={`found-${chat.id}`} chat={chat} onClick={onOpenFound} />
        ))}
      </ul>
    </div>
  ) : (
    <div className="messages__empty">
      {searchRow}
      <ChatEmpty
        scene={view ? 'search' : folderId ? 'archive' : 'message'}
        title={view ? 'Ничего не найдено' : folderId ? 'В папке пока нет чатов' : 'Пока нет чатов'}
        text={view ? (folderId ? 'В этой папке нет подходящих чатов.' : 'Попробуйте поискать по имени или по тексту последнего сообщения.') : undefined}
      >
        {view ? (
          <button type="button" className="messages__empty-action" onClick={folderId ? onSearchEverywhere : onClearQuery}>
            {folderId ? 'Искать во всех чатах' : 'Очистить запрос'}
          </button>
        ) : folderId && (
          <button type="button" className="messages__empty-action" onClick={() => navigate(folderPath(folderId))}>
            Настроить
          </button>
        )}
      </ChatEmpty>
    </div>
  );
});

export function MessagesPage() {
  const [query, setQuery] = useState('');
  const root = useRef<HTMLElement | null>(null);
  const [searching, setSearching] = useSearchTransition(root);
  const searchInput = useRef<HTMLInputElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const inList = isWhiteBackground();
  const openSearch = useCallback(() => { stopFolderEdit(); setSearching(true); }, [setSearching]);
  useLayoutEffect(() => {
    if (inList && searching) searchInput.current?.focus({ preventScroll: true });
  }, [inList, searching]);
  const closeSearch = useCallback(() => {
    searchInput.current?.blur();
    setQuery('');
    setSearching(false);
  }, [setSearching]);
  const [filter, setFilter] = useState<Filter>('all');
  // Пока страницы ведёт палец, чипс подсвечивает ту, что ближе к положению; отпустили — выбранный фильтр
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const chats = useChats();
  const folders = useFolders('chats');
  const { previews, unreadFirst } = useSectionSettings('chats');
  // Пока чипсы переставляют, страницы пейджера стоят в прежнем порядке (см. useFrozenWhile); чипсы показывают живой порядок
  const folderEditing = useFolderEditing('chats');
  const liveSections = useFolderSections('chats');
  const filters = useFrozenWhile(folderEditing, liveSections);
  const liveOrder = liveSections.join('|');
  const folderMenu = useFolderMenu('chats');
  const [toast, say] = useToast();
  const [undoArchive, setUndoArchive] = useState<string[]>([]);
  const sel = useChatSelection(say, setUndoArchive);
  useEffect(() => { if (!toast) setUndoArchive([]); }, [toast]);
  // Экран нужен историям (открываются поверх него): после монтирования он попадает в состояние
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el;
    setScreen(el);
  }, []);

  const [storyOverlay, setStoryOverlay] = useState<StoryOverlay | null>(null);
  const [composing, setComposing] = useState(false);
  const closeStory = () => {
    setStoryOverlay(null);
    setComposing(false);
  };
  const storyOpen = composing || storyOverlay !== null;
  useEffect(() => {
    if (!storyOpen) return;
    const unguard = guardBack(closeStory);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && composing) closeStory();
    };
    window.addEventListener('keydown', escape);
    return () => { unguard(); window.removeEventListener('keydown', escape); };
  }, [storyOpen, composing]);
  const authors = useStoryAuthors();
  const storyAuthors = useMemo(() => new Map(authors.filter(({ stories }) => stories.length).map((author) => [author.id, author])), [authors]);
  const ownStory = storyAuthors.get('me');
  const contacts = useMemo(() => chats.flatMap(chat => {
    const author = storyAuthors.get(chat.id);
    return author && !chat.archived ? [author] : [];
  }), [chats, storyAuthors]);

  /** Страницы пейджера привязаны к номерам, поэтому когда папки добавили, убрали или переставили, пейджер строится заново */
  const order = filters.join('|');

  // Открытую папку удалили: остаёмся на «Все»
  useEffect(() => {
    if (!filters.includes(filter)) setFilter('all');
  }, [filters, filter]);

  const recentChats = useMemo(() => chats
    .filter((chat) => !chat.favorites && !chat.archived && chat.lastMessage)
    .slice(0, 8).map((chat) => chat.id), [chats]);

  // Открытие чата помечает его прочитанным и ведёт в переписку
  const openChat = useCallback((chat: Chat) => {
    recordVisit('chats', chat.id, recentChats);
    navigate(`/chat/${chat.id}`);
  }, [recentChats]);

  // Одно последнее совпадение на чат для всех папок, подсказки и перехода к сообщению.
  const search = query.trim().toLowerCase();
  const messageMatches = useMemo(() => {
    const results = new Map<string, string>();
    if (!search) return results;
    for (const chat of chats) {
      if (chat.name.toLowerCase().includes(search)) continue;
      const preview = latestMatchPreview(chat.id, search);
      if (preview) results.set(chat.id, preview);
    }
    return results;
  }, [chats, search]);

  const matchingChats = useMemo(() => search ? chats.filter(chat =>
    chat.name.toLowerCase().includes(search) || chat.lastMessage.toLowerCase().includes(search)
    || chat.username?.toLowerCase().includes(search) || messageMatches.has(chat.id)
  ) : null, [chats, search, messageMatches]);

  // Пока выдача открыта над папками, не заменяем их строки и не сбрасываем прокрутку.
  const folderMatches = inList ? null : matchingChats;
  const folderQuery = inList ? '' : query.trim();
  const lists = useMemo(() => filters.map((id) => {
    const members = id === 'all' ? null : new Set(folders.find((f) => f.id === id)?.ids);
    // Архивные чаты доступны в поиске по всем чатам.
    const rows = (folderMatches ?? chats).filter(chat => (!chat.archived || (folderMatches && id === 'all'))
      && (!members || (!chat.favorites && members.has(chat.id))));
    if (!unreadFirst || folderMatches) return rows;
    const rank = (chat: Chat) => chat.pinned ? 0 : chat.unread > 0 ? 1 : 2;
    return rows.sort((a, b) => rank(a) - rank(b));
  }), [chats, folders, filters, folderMatches, unreadFirst]);

  // Поиск находит и публичные группы и каналы, в которых вас нет: по названию или адресу @имя
  const publicGroups = useAllGroups();
  const found = useMemo<Chat[]>(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    if (!q) return [];
    return publicGroups
      .filter((g) => g.isPublic && !isMember(g) && (g.name.toLowerCase().includes(q) || g.username.toLowerCase().includes(q)))
      .map((g) => ({ id: g.chatId, name: g.name, avatar: g.avatar, kind: g.kind, lastMessage: `@${g.username}, ${countText(g)}`, time: '', unread: 0 }));
  }, [publicGroups, query]);
  const folderFound = inList ? null : found;
  const openFound = useCallback((chat: Chat) => {
    const username = publicGroups.find((g) => g.chatId === chat.id)?.username;
    if (username) recordVisit('chats', chat.id, recentChats);
    if (username) navigate(`/join/@${username}`);
  }, [publicGroups, recentChats]);

  // Долгое нажатие на строку включает выбор, дальше нажатие выбирает и снимает; вне выбора строка открывает чат
  const { toggle, selecting } = sel;
  /** При долгом нажатии отпускание пальца может попасть в соседнюю строку. */
  const heldAt = useRef(0);
  const tapChat = useCallback(
    (chat: Chat) => {
      if (Date.now() - heldAt.current < 400) return;
      if (selecting) toggle(chat);
      else openChat(chat);
    },
    [selecting, toggle, openChat],
  );
  const holdChat = useCallback(
    (chat: Chat) => {
      /** палец ещё на экране: клик, которым закончится нажатие, не считаем; отсчёт от отпускания */
      heldAt.current = Infinity;
      const release = () => {
        heldAt.current = Date.now();
        window.removeEventListener('pointerup', release, true);
        window.removeEventListener('pointercancel', release, true);
      };
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', release, true);
      toggle(chat);
    },
    [toggle],
  );

  const searchEverywhere = useCallback(() => {
    setFilter('all');
    root.current?.querySelector<HTMLButtonElement>('.screen-header__chips .chip')?.focus({ preventScroll: true });
  }, []);
  const clearQuery = useCallback(() => {
    setQuery('');
    searchInput.current?.focus({ preventScroll: true });
  }, []);

  const index = Math.max(0, filters.indexOf(filter));
  const { search: floatingSearch, collapsed: searchCollapsed, sync: syncSearch, follow: followSearch, chipsHost } = useFloatingSearch(root, inList);
  useLayoutEffect(() => {
    syncSearch(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > :is(.messages__list, .messages__empty)') ?? null);
  }, [index, order, folderQuery, lists, selecting, syncSearch]);
  const onListScroll = (event: UIEvent<HTMLElement>) => {
    const list = event.target;
    if (list instanceof HTMLElement && list.matches(':is(.messages__list, .messages__empty):not([inert] *)')) {
      syncSearch(list);
    }
  };
  const showStories = !searching && !selecting && !folderEditing;
  useDialogPull(root, showStories, index, order, !lists[index]?.length);
  const openStory = useCallback((startId: string, anchor: HTMLElement, fromHeader = false) => {
    if (!screen || !storyAuthors.has(startId)) return;
    const queue = fromHeader ? [...contacts] : (lists[index] ?? []).flatMap(({ id }) => {
      const author = storyAuthors.get(id);
      return author ? [author] : [];
    });
    if (ownStory && (fromHeader || filter === 'all' || startId === 'me')) queue.unshift(ownStory);
    if (!queue.some(({ id }) => id === startId)) return;
    const from = anchor.getBoundingClientRect();
    const to = screen.getBoundingClientRect();
    setStoryOverlay({ queue, startId, origin: { x: from.left + from.width / 2 - to.left, y: from.top + from.height / 2 - to.top } });
  }, [screen, storyAuthors, lists, index, filter, ownStory, contacts]);

  const pages = useMemo(
    () => filters.map((id, i) => ({
      key: id,
      node: (
        <ChatList
          searchRow={inList && <>
            {!searching && (
              <div className="list-search">
                <SearchField value="" onChange={setQuery} placeholder="Поиск по чатам" onFocus={openSearch} />
              </div>
            )}
            <div className="sticky-tabs" data-no-page-swipe />
          </>}
          withArchive={id === 'all' && !searching && !selecting && !folderEditing}
          chats={lists[i]}
          found={id === 'all' && folderFound ? folderFound : []}
          folderId={id === 'all' ? undefined : id}
          storyAuthors={storyAuthors}
          onOpenStory={selecting ? undefined : openStory}
          onOpen={tapChat}
          onMenu={holdChat}
          onOpenFound={openFound}
          onSearchEverywhere={searchEverywhere}
          onClearQuery={clearQuery}
          selected={sel.ids}
          view={folderQuery}
        />
      ),
    })),
    [inList, searching, folderEditing, openSearch, filters, lists, tapChat, holdChat, sel.ids, folderQuery, folderFound, openFound, searchEverywhere, clearQuery, selecting, storyAuthors, openStory],
  );

  // Свайп по самим чипсам: с «Все» вправо — в тесты, с последнего чипса влево — в профиль (по списку это делает пейджер)
  const onChips = (origin: Element) => Boolean(origin.closest('.screen-header__chips'));
  const atStart = useRef(true);
  const atEnd = useRef(false);
  atStart.current = index === 0;
  atEnd.current = index === filters.length - 1;
  useChipsDrag(root);
  useTabSwipe(root, 'right', 'tests', (o) => onChips(o) && atStart.current);
  useTabSwipe(root, 'left', 'profile', (o) => onChips(o) && atEnd.current);
  const shown = dragIndex ?? index;

  const onDrag = useCallback(
    (position: number | null) => {
      setDragIndex(position === null ? null : Math.round(Math.min(filters.length - 1, Math.max(0, position))));
    },
    [filters.length],
  );

  // Цвет чипсов идёт за положением страниц, а не прыгает на середине
  const onPosition = useCallback((position: number, via?: PositionVia) => {
    if (inList) followSearch(':scope > .swipe-pager .swipe-pager__track', position, via);
    const chips = chipsRef.current?.querySelectorAll<HTMLElement>('.chip');
    if (chips) followChips(chips, position, via);
    const row = chipsRef.current;
    if (row) centerChips(row, position, '.chip', via);
  }, [inList, followSearch]);

  // В покое подвижная заливка стоит под выбранным чипсом; пересчёт при смене выбора, счётчиков, папок, размера и после загрузки шрифтов
  const keptOrder = useRef('');
  const countsKey = chats.map((c) => (c.archived || c.favorites ? 0 : c.unread > 0 ? 1 : 0)).join('');
  useLayoutEffect(() => {
    const row = chipsRef.current;
    if (!row) return;
    const place = () => {
      const chips = Array.from(row.querySelectorAll<HTMLElement>(':scope > .chip'));
      // Пока страницы идут (жест или пружина), заливка стоит там, где её поставил followChips: прыгать к выбранному нельзя
      const kept = row.querySelector<HTMLElement>(':scope > .chips-pill')?.dataset.weights?.split(',').map(Number);
      const at = liveOrder.split('|').indexOf(filters[index]);
      placePill(chips, kept && kept.length === chips.length && liveOrder === keptOrder.current ? kept : chips.map((_, i) => (i === at ? 1 : 0)));
      keptOrder.current = liveOrder;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(row);
    row.querySelectorAll('.chip').forEach((c) => watch.observe(c));
    void document.fonts?.ready.then(place);
    return () => watch.disconnect();
  }, [index, order, liveOrder, countsKey, searching]);

  return (
    <section ref={setRoot} data-collections className="messages messages--dialogs" onScrollCapture={onListScroll} data-selecting={selecting ? '' : undefined} data-searching={searching ? '' : undefined}>
      <ChatsHeader
        stories={showStories && (
          <StoryStrip contacts={contacts} own={ownStory} onAdd={() => setComposing(true)}
            onOpen={(id, anchor) => openStory(id, anchor, true)} />
        )}
        chipsHost={chipsHost}
        chipsRef={chipsRef}
        inlineSearch={
          <div className="floating-search" ref={floatingSearch} {...({ inert: searchCollapsed && !searching ? '' : undefined } as object)}>
            {(!inList || searching) && <SearchField value={query} onChange={setQuery} placeholder="Поиск по чатам"
              hints={inList && searching ? CHAT_SEARCH_HINTS : undefined}
              inputRef={searchInput} onClear={() => setQuery('')}
              onFocus={inList ? undefined : openSearch}
              onDismiss={searching ? closeSearch : undefined}
              onKeyDown={inList ? undefined : (event) => {
                if (event.key === 'Escape') closeSearch();
                if (event.key === 'Enter') searchInput.current?.blur();
              }} />}
          </div>
        }
        selection={sel.header(chats, screen)}
        chips={
          <>
            {liveSections.map((id) => {
              const folder = folders.find((item) => item.id === id);
              const section = folder ?? getFolder('chats', id);
              if (!section) return null;
              const { name, muted, color, ink, badge, badgeInk } = section;
              return (
                <Chip
                  key={id}
                  follow
                  tone="chat"
                  active={filters[shown] === id}
                  count={unreadInFolder(chats, section)}
                  muted={muted}
                  folder={{ scope: 'chats', id, removable: Boolean(folder) }}
                  paint={{ color, ink, badge, badgeInk }}
                  onClick={() => setFilter(id)}
                  onLongPress={(chip) => folderMenu.open(id, chip)}
                >
                  {name}
                </Chip>
              );
            })}
          </>
        }
      />

      {searching && (
        <SearchHub onClose={closeSearch} scope="chats" query={query} initial={recentChats}
          entries={[...(matchingChats ?? lists[filters.indexOf('all')]), ...found].map((chat) => ({
            id: chat.id, name: chat.name, short: chat.name.split(' ')[0], image: chat.avatar, unread: chat.unread,
            note: (previews ? messageMatches.get(chat.id) : undefined) ?? searchStatus(chat, publicGroups.find((group) => group.chatId === chat.id)?.isPublic),
            kind: chat.kind ?? (chat.favorites ? 'saved' : 'person'),
          }))}
          onOpen={(id) => {
            const chat = chats.find((item) => item.id === id);
            if (chat) {
              if (messageMatches.has(id)) openMatch(id, query.trim());
              openChat(chat);
            }
            else {
              const result = found.find((item) => item.id === id);
              if (result) openFound(result);
            }
          }}
        />
      )}
      <SwipePager key={order} index={index} pages={pages} onIndexChange={(i) => setFilter(filters[i])} onPosition={onPosition} onDrag={onDrag} onEdgeSwipe={(d) => switchTab(d > 0 ? 'profile' : 'tests', d > 0 ? 'slide-next' : 'slide-prev')} />

      {screen && composing && createPortal(
        <StoryComposer onClose={closeStory} onDone={() => { closeStory(); say('История опубликована'); }} />,
        screen,
      )}
      {screen && storyOverlay && createPortal(
        <StoryViewer {...storyOverlay} onClose={closeStory} />,
        screen,
      )}
      {folderMenu.node}
      {toast && <Toast text={<>{toast}{undoArchive.length > 0 && toast.includes('архив') && (
        <button className="messages__undo" onClick={() => {
          setArchivedMany(undoArchive, false);
          setUndoArchive([]);
          say('Возвращено из архива');
        }}>Отменить</button>
      )}</>} />}
    </section>
  );
}
