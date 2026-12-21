import { openMatch } from '../../data/chatSession';
import { getFolder } from '../../data/folders';
import { SearchHub, recordVisit } from '../../components/SearchField/SearchHub';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { createPortal } from 'react-dom';
import { presenceLabel } from '../../data/contacts';
import { getMessages, setArchivedMany, useChats } from '../../data/chatStore';
import { countText, isMember, useAllGroups } from '../../data/groups';
import { SearchField } from '../../components/SearchField/SearchField';
import { useFloatingSearch } from '../../utils/floatingRow';
import { ChatItem } from '../../components/ChatItem/ChatItem';
import { useListMotion } from '../../utils/listMotion';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { Chip } from '../../components/Chip/Chip';
import { ChatEmpty } from '../../components/EmptyState/ChatEmpty';
import { folderPath, useFolderMenu } from '../../components/FolderMenu/useFolderMenu';
import { IconComposeMk } from '../../components/ChatItem/ChatIcons';
import { ChatsHeader } from './ChatsHeader';
import { useChatSelection } from './ChatSelection';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { switchTab, useChipsDrag, useTabSwipe } from '../../utils/tabNav';
import type { Chat } from '../../data/chats';
import { useFolderEditing, useFrozenWhile } from '../../data/folderEdit';
import { useFolderSections, useFolders } from '../../data/folders';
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

/** 'all' или номер папки */
type Filter = string;
type StoryOverlay = 'compose' | { queue: StoryAuthor[]; startId: string; origin: { x: number; y: number } };

/** Чаты одного фильтра: страница пейджера со своей прокруткой. */
const ChatList = memo(function ChatList({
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
      <ul ref={rows} className="chat-list messages__rows">
        {favorites && <ChatItem chat={favorites} onClick={onOpen} />}
        {others.map((chat) => {
          const author = onOpenStory && storyAuthors.get(chat.id);
          const story = author && onOpenStory ? {
            unseen: author.stories.filter(({ id }) => !isSeen(id)).length,
            onOpen: (anchor: HTMLElement) => onOpenStory(chat.id, anchor),
          } : undefined;
          return <ChatItem key={chat.id} chat={chat} story={story} hidePresence onClick={onOpen} onLongPress={onMenu} selected={selected.includes(chat.id)} />;
        })}
        {found.length > 0 && (
          <li className="messages__found" role="presentation">
            Публичные общие чаты и каналы
          </li>
        )}
        {found.map((chat) => (
          <ChatItem key={`found-${chat.id}`} chat={chat} hidePresence onClick={onOpenFound} />
        ))}
      </ul>
    </div>
  ) : (
    <div className="messages__empty">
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
  const [searching, setSearching] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const closeSearch = useCallback(() => {
    searchInput.current?.blur();
    setQuery('');
    setSearching(false);
  }, []);
  const [filter, setFilter] = useState<Filter>('all');
  // Пока страницы ведёт палец, чипс подсвечивает ту, что ближе к положению; отпустили — выбранный фильтр
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const chats = useChats();
  const folders = useFolders('chats');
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
  const root = useRef<HTMLElement | null>(null);
  // Экран нужен историям (открываются поверх него): после монтирования он попадает в состояние
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el;
    setScreen(el);
  }, []);

  const [storyOverlay, setStoryOverlay] = useState<StoryOverlay | null>(null);
  const closeStory = () => setStoryOverlay(null);
  const storyOpen = storyOverlay !== null;
  useEffect(() => {
    if (storyOpen) return guardBack(() => setStoryOverlay(null));
  }, [storyOpen]);
  const authors = useStoryAuthors();
  const storyAuthors = useMemo(() => new Map(authors.filter(({ stories }) => stories.length).map((author) => [author.id, author])), [authors]);
  const ownStory = storyAuthors.get('me');

  /** Страницы пейджера привязаны к номерам, поэтому когда папки добавили, убрали или переставили, пейджер строится заново */
  const order = filters.join('|');

  // Открытую папку удалили: остаёмся на «Все»
  useEffect(() => {
    if (!filters.includes(filter)) setFilter('all');
  }, [filters, filter]);

  // Счётчик чипса = число непрочитанных ЧАТОВ в нём (не сообщений).
  // «Избранное» не считается нигде (его строка без счётчика); папки — только свои чаты. При нуле кружок скрыт.
  const countOf = (id: Filter) => {
    const members = id === 'all' ? null : new Set(folders.find((f) => f.id === id)?.ids);
    return chats.filter((c) => !c.archived && c.unread > 0 && !c.favorites && (members === null || members.has(c.id))).length;
  };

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
      const history = getMessages(chat.id);
      for (let i = history.length - 1; i >= 0 && !results.has(chat.id); i--) {
        const { messages } = history[i];
        for (let j = messages.length - 1; j >= 0; j--) {
          const text = messages[j].text;
          const at = text.toLowerCase().indexOf(search);
          if (at < 0) continue;
          const before = text.slice(0, at);
          const context = before.match(/\S{1,8}\s+$/u)?.[0] ?? '';
          const start = at <= 12 ? 0 : at - context.length;
          results.set(chat.id, (start > 0 ? '…' : '') + text.slice(start).replace(/\s+/g, ' '));
          break;
        }
      }
    }
    return results;
  }, [chats, search]);

  // По странице на фильтр: пролистать список вбок можно так же, как разделы в чате
  const lists = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (chat: Chat) => !q || chat.name.toLowerCase().includes(q) || chat.lastMessage.toLowerCase().includes(q)
      || chat.username?.toLowerCase().includes(q)
      || messageMatches.has(chat.id);
    return filters.map((id) => {
      const members = id === 'all' ? null : new Set(folders.find((f) => f.id === id)?.ids);
      // Чаты из архива видны только в поиске по всем чатам
      return chats.filter((chat) => (!chat.archived || (!!q && id === 'all')) && (members === null || (!chat.favorites && members.has(chat.id))) && matches(chat));
    });
  }, [chats, folders, filters, query, messageMatches]);

  // Поиск находит и публичные группы и каналы, в которых вас нет: по названию или адресу @имя
  const publicGroups = useAllGroups();
  const found = useMemo<Chat[]>(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    if (!q) return [];
    return publicGroups
      .filter((g) => g.isPublic && !isMember(g) && (g.name.toLowerCase().includes(q) || g.username.toLowerCase().includes(q)))
      .map((g) => ({ id: g.chatId, name: g.name, avatar: g.avatar, kind: g.kind, lastMessage: `@${g.username}, ${countText(g)}`, time: '', unread: 0 }));
  }, [publicGroups, query]);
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
  const { search: floatingSearch, collapsed: searchCollapsed, sync: syncSearch } = useFloatingSearch(root);
  useLayoutEffect(() => {
    syncSearch(root.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) > .messages__list') ?? null);
  }, [index, order, query, selecting, syncSearch]);
  const lastScroll = useRef(0);
  useLayoutEffect(() => {
    lastScroll.current = 0;
    root.current?.removeAttribute('data-hide-fab');
  }, [index, searching, selecting]);
  const onListScroll = (event: UIEvent<HTMLElement>) => {
    const list = event.target;
    if (list instanceof HTMLElement && list.matches('.messages__list:not([inert] *)')) {
      syncSearch(list);
      const y = Math.max(0, list.scrollTop);
      if (Math.abs(y - lastScroll.current) >= 12 || y === 0) {
        root.current?.toggleAttribute('data-hide-fab', y > 24 && y > lastScroll.current);
        lastScroll.current = y;
      }
    }
  };
  const openStory = useCallback((startId: string, anchor: HTMLElement) => {
    if (!screen || !storyAuthors.has(startId)) return;
    const queue = (lists[index] ?? []).flatMap(({ id }) => {
      const author = storyAuthors.get(id);
      return author ? [author] : [];
    });
    if (ownStory && (filter === 'all' || startId === 'me')) queue.unshift(ownStory);
    if (!queue.some(({ id }) => id === startId)) return;
    const from = anchor.getBoundingClientRect();
    const to = screen.getBoundingClientRect();
    setStoryOverlay({ queue, startId, origin: { x: from.left + from.width / 2 - to.left, y: from.top + from.height / 2 - to.top } });
  }, [screen, storyAuthors, lists, index, filter, ownStory]);

  const pages = useMemo(
    () => filters.map((id, i) => ({
      key: id,
      node: (
        <ChatList
          chats={lists[i]}
          found={id === 'all' ? found : []}
          folderId={id === 'all' ? undefined : id}
          storyAuthors={storyAuthors}
          onOpenStory={selecting ? undefined : openStory}
          onOpen={tapChat}
          onMenu={holdChat}
          onOpenFound={openFound}
          onSearchEverywhere={searchEverywhere}
          onClearQuery={clearQuery}
          selected={sel.ids}
          view={query.trim()}
        />
      ),
    })),
    [filters, lists, tapChat, holdChat, sel.ids, query, found, openFound, searchEverywhere, clearQuery, selecting, storyAuthors, openStory],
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
    const chips = root.current?.querySelectorAll<HTMLElement>('.chats-header .screen-header__chips .chip');
    if (chips) followChips(chips, position, via);
    const row = root.current?.querySelector<HTMLElement>('.screen-header__chips');
    if (row) centerChips(row, position, '.chip', via);
  }, []);

  // В покое подвижная заливка стоит под выбранным чипсом; пересчёт при смене выбора, счётчиков, папок, размера и после загрузки шрифтов
  const keptOrder = useRef('');
  const countsKey = chats.map((c) => (c.archived || c.favorites ? 0 : c.unread > 0 ? 1 : 0)).join('');
  useLayoutEffect(() => {
    const row = root.current?.querySelector<HTMLElement>('.screen-header__chips');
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
    <section ref={setRoot} className="messages messages--dialogs" onScrollCapture={onListScroll} data-selecting={selecting ? '' : undefined} data-searching={searching ? '' : undefined}>
      <ChatsHeader
        avatarStory={{
          onAdd: () => setStoryOverlay('compose'),
          seen: ownStory?.stories.every(({ id }) => isSeen(id)),
          onOpen: ownStory ? (anchor) => openStory('me', anchor) : undefined,
        }}
        inlineSearch={
          <div className="floating-search" ref={floatingSearch} {...({ inert: searchCollapsed && !searching ? '' : undefined } as object)}>
            <SearchField value={query} onChange={setQuery} placeholder="Поиск по чатам"
              inputRef={searchInput} onClear={() => setQuery('')}
              onFocus={() => setSearching(true)}
              onDismiss={searching ? closeSearch : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeSearch();
                if (event.key === 'Enter') searchInput.current?.blur();
              }} />
          </div>
        }
        selection={sel.header(chats, screen)}
        chips={
          <>
            {liveSections.map((id) => {
              const folder = folders.find((item) => item.id === id);
              const { name, muted, color, ink, badge } = folder ?? getFolder('chats', id) ?? {};
              return (
                <Chip
                  key={id}
                  follow
                  tone="chat"
                  active={filters[shown] === id}
                  count={countOf(id)}
                  muted={muted}
                  folder={{ scope: 'chats', id, removable: Boolean(folder) }}
                  paint={{ color, ink, badge }}
                  onClick={() => setFilter(id)}
                  onLongPress={(chip) => folderMenu.open(id, chip)}
                >
                  {name ?? 'Все'}
                </Chip>
              );
            })}
          </>
        }
      />

      {searching && (
        <SearchHub onClose={closeSearch} scope="chats" query={query} initial={recentChats}
          entries={[...lists[filters.indexOf('all')], ...found].map((chat) => ({
            id: chat.id, name: chat.name, short: chat.name.split(' ')[0], image: chat.avatar, unread: chat.unread,
            note: messageMatches.get(chat.id) ?? searchStatus(chat, publicGroups.find((group) => group.chatId === chat.id)?.isPublic),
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
      {!selecting && !searching && !folderEditing && (
        <button type="button" className="messages__fab" aria-label="Новый чат" onClick={() => navigate('/new')}>
          <IconComposeMk />
        </button>
      )}
      <SwipePager key={order} index={index} pages={pages} onIndexChange={(i) => setFilter(filters[i])} onPosition={onPosition} onDrag={onDrag} onEdgeSwipe={(d) => switchTab(d > 0 ? 'profile' : 'tests', d > 0 ? 'slide-next' : 'slide-prev')} />

      {screen && storyOverlay && createPortal(
        storyOverlay === 'compose' ? <StoryComposer onClose={closeStory} onDone={closeStory} /> :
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
