import { ScreenBoundary, TabLoading } from './app/ScreenBoundary';
import { ActivityReminder } from './components/TestSettings/ActivitySchedule';
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { TabBar, type TabId } from './components/TabBar/TabBar';
import { reducedMotion } from './utils/swipe';
import { registerTabSwitch } from './utils/tabNav';
import { TaskSettings } from './components/TestSettings/TaskSettingsLazy';
import { TestSettings } from './components/TestSettings/TestSettingsLazy';
import { getChat } from './data/chatStore';
import { getFolder, type FolderScope } from './data/folders';
import { findLibraryTask, LIBRARY } from './data/library';
import { FAVORITES_CHAT } from './data/selfTest';
import { MessagesPage } from './pages/MessagesPage/MessagesPage';
import { goBack, keepTabbarOnNextShow, navigate, tabForPath, useRoute, type DocumentPanel } from './router';
import { useEdgeBack } from './utils/edgeBack';
import { LayerContext, type TabAction } from './utils/layer';
import type { TransitionKind } from './utils/transition';

import { groupParentOf, groupSubOf } from './pages/GroupPages/paths';
import { type NewStep } from './pages/NewChatPage/NewChatPage';

const foldersPath = '/folders';
const ChatPage = lazy(() => import('./pages/ChatPage/ChatPage').then(m => ({ default: m.ChatPage })));
const ChatJournalScreen = lazy(() => import('./pages/ChatPage/ChatScreens').then(m => ({ default: m.ChatJournalScreen })));
const ChatResultScreen = lazy(() => import('./pages/ChatPage/ChatScreens').then(m => ({ default: m.ChatResultScreen })));
const ChatSentTestScreen = lazy(() => import('./pages/ChatPage/ChatScreens').then(m => ({ default: m.ChatSentTestScreen })));
const ChatTaskScreen = lazy(() => import('./pages/ChatPage/ChatScreens').then(m => ({ default: m.ChatTaskScreen })));
const ChatTestScreen = lazy(() => import('./pages/ChatPage/ChatScreens').then(m => ({ default: m.ChatTestScreen })));
const ChatCommentsPage = lazy(() => import('./pages/ChatPage/ChatCommentsPage').then(m => ({ default: m.ChatCommentsPage })));
const ChatTabsPage = lazy(() => import('./pages/ChatTabsPage/ChatTabsPage').then(m => ({ default: m.ChatTabsPage })));
const ContactPage = lazy(() => import('./pages/ContactPage/ContactPage').then(m => ({ default: m.ContactPage })));
const EventsPage = lazy(() => import('./pages/EventsPage/EventsPage').then(m => ({ default: m.EventsPage })));
const FolderPage = lazy(() => import('./pages/FolderPage/FolderPage').then(m => ({ default: m.FolderPage })));
const FoldersPage = lazy(() => import('./pages/FoldersPage/FoldersPage').then(m => ({ default: m.FoldersPage })));
const PersonProfilePage = lazy(() => import('./pages/PersonProfilePage/PersonProfilePage').then(m => ({ default: m.PersonProfilePage })));
const ProfileEditPage = lazy(() => import('./pages/ProfilePage/ProfileEdit').then(m => ({ default: m.ProfileEditPage })));
const PhotoGallery = lazy(() => import('./pages/PhotosPage/PhotoGallery').then(m => ({ default: m.PhotoGallery })));
const PhotosPage = lazy(() => import('./pages/PhotosPage/PhotosPage').then(m => ({ default: m.PhotosPage })));
const StoryArchive = lazy(() => import('./pages/PhotosPage/StoryArchive').then(m => ({ default: m.StoryArchive })));
// Раздел и его стили должны быть готовы вместе. При быстром переходе
// React.lazy ждёт тот же запрос, который начал обработчик нажатия.
function tabModule<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= load();
}
const tabModules = {
  profile: tabModule(() => import('./pages/ProfilePage/ProfilePage').then(m => ({ default: m.ProfilePage }))),
  tasks: tabModule(() => import('./pages/TasksPage/TasksPage').then(m => ({ default: m.TasksPage }))),
  tests: tabModule(() => import('./pages/TestsPage/TestsPage').then(m => ({ default: m.TestsPage }))),
};
const ProfilePage = lazy(tabModules.profile);
const TasksPage = lazy(tabModules.tasks);
const TestsPage = lazy(tabModules.tests);
const SharedTaskVariantScreen = lazy(() => import('./components/TestSettings/SharedTaskVariantScreen').then(m => ({ default: m.SharedTaskVariantScreen })));
const ArchivePage = lazy(() => import('./pages/ArchivePage/ArchivePage').then(m => ({ default: m.ArchivePage })));
const NewChatPage = lazy(() => import('./pages/NewChatPage/NewChatPage').then(m => ({ default: m.NewChatPage })));
const GroupScreen = lazy(() => import('./pages/GroupPages/GroupRoute').then(m => ({ default: m.GroupScreen })));
const JoinPage = lazy(() => import('./pages/GroupPages/JoinPage').then(m => ({ default: m.JoinPage })));
const SectionSettingsPage = lazy(() => import('./pages/SectionSettings/SectionSettingsPage'));
function settingsSection(path: string) {
  return /^\/settings\/(tests|tasks|chats)$/.exec(path)?.[1] as FolderScope | undefined;
}

/** Что показывает адрес: key один и тот же, пока на экране тот же экран, поэтому при смене слоёв он не рисуется заново */
interface Screen {
  key: string;
  node: ReactNode;
  /** Атрибут data-pm включает стили мессенджера для слоя экрана. */
  pm?: boolean;
}

/** Экран по адресу, ещё не построенный: у экрана и при смене слоёв один и тот же key */
interface Resolved {
  key: string;
  build: () => ReactNode;
  pm?: boolean;
}

/**
 * Адреса чата: /chat/<чат>, /chat/<чат>/history (история), /chat/<чат>/tests/<тест> (настройка теста внутри чата), /chat/<чат>/tasks/<задание> (настройка задания)
 * и /chat/<чат>/result/<результат> (результат теста или задания); /chat/<чат>/contact — профиль собеседника; /chat/<чат>/tabs — настройки вкладок чата
 */
const CHAT_ROUTE = /^\/chat\/([^/]+)(?:\/(tests|tasks|result|sent|comments|journal|entry)\/([^/]+)|\/(contact|profile|tabs|history))?/;

/** Мастер нового чата: /new (контакты), /new/group, /new/group/info, /new/channel, /new/channel/type, /new/channel/members */
const NEW_STEPS: Record<string, NewStep> = {
  '/new': 'start',
  '/new/group': 'group',
  '/new/group/info': 'group-info',
  '/new/channel': 'channel',
  '/new/channel/type': 'channel-type',
  '/new/channel/members': 'channel-members',
};
const newStepOf = (path: string): NewStep | undefined => NEW_STEPS[path.replace(/\/$/, '')];

/** Вступление по ссылке-приглашению или адресу @имя: /join/<код> */
const JOIN_ROUTE = /^\/join\/([^/]+)\/?$/;

/** Адрес настроек папки: /folder/<папка>; раздел (чаты, тесты, задания) определяет вкладка, на которой он открыт */
const FOLDER_ROUTE = /^\/folder\/([^/]+)/;

/** Куда вёл бы «назад» с этого адреса, если истории нет (открыли по прямой ссылке) */
function parentOf(path: string): string | null {
  if (path.startsWith('/@')) return null;
  const scope = settingsSection(path);
  if (scope) return scope === 'chats' ? '/' : `/${scope}/`;
  // Мастер нового чата: шаг ведёт на предыдущий, первый — в список
  if (newStepOf(path)) {
    const steps: Record<NewStep, string> = { start: '/', group: '/new', 'group-info': '/new/group', channel: '/new', 'channel-type': '/new/channel', 'channel-members': '/new/channel/type' };
    return steps[newStepOf(path)!];
  }
  // Страницы группы и канала: каждая ведёт на страницу выше (ссылка → список ссылок → управление → группа → чат)
  const grp = groupSubOf(path);
  if (grp) return groupParentOf(grp.chatId, grp.sub);
  if (JOIN_ROUTE.test(path)) return '/';
  if (path.startsWith('/profile/photos/album/')) return '/profile/photos/albums';
  if (path.startsWith('/profile/photos/stories/folder/')) return '/profile/photos/stories';
  const variant = path.match(/^(.*)\/tasks\/([^/]+)$/);
  const baseId = variant && findLibraryTask(variant[2])?.variantBaseId;
  if (variant && baseId) return `${variant[1]}/tasks/${baseId}`;
  const library = path.match(/^\/(tasks|tests)\/[^/]+$/);
  if (library) return `/${library[1]}/`;
  const libraryEntry = /^\/tasks\/(?:entry|sent)\/([^/]+)$/.exec(path);
  if (libraryEntry) return `/tasks/journal/${libraryEntry[1]}`;
  if (/^\/tasks\/(journal|result|shared)\//.test(path)) return '/tasks/';
  const entry = path.match(/^(\/chat\/[^/]+)\/entry\/([^/]+)/);
  if (entry) return `${entry[1]}/journal/${entry[2]}`;
  const nested = path.match(/^(\/chat\/[^/]+)\/(?:(?:tests|tasks|result|sent|comments|journal)\/|contact|profile|tabs)/);
  // Профиль собеседника лежит над его карточкой, карточка — над чатом
  if (nested) return path.endsWith('/profile') ? `${nested[1]}/contact` : nested[1];
  return path === '/' ? null : '/';
}

/**
 * Один экран-слой. Верхний лежит поверх всего, нижний (тот, куда вернёмся) спрятан, но уже нарисован
 * и показывается при жесте «назад» (utils/edgeBack.ts), поэтому в нём сохраняются прокрутка и набранное.
 */
function Layer({ top, pm, panel, children }: { top: boolean; pm?: boolean; panel?: DocumentPanel; children: ReactNode }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  // Действие принадлежит конкретному экрану, в том числе при свайпе назад.
  const [action, setAction] = useState<TabAction>();
  const info = useMemo(() => ({ top, element, action, setAction, panel }), [top, element, action, panel]);
  // Нижний экран не получает нажатий и фокуса, даже когда виден при жесте
  useLayoutEffect(() => {
    if (element) element.inert = !top;
  }, [element, top]);
  return (
    <div ref={setElement} className="screen" data-layer={top ? 'top' : 'under'} data-pm={pm ? '' : undefined}>
      <LayerContext.Provider value={info}>{children}</LayerContext.Provider>
      <div className="screen__dim" aria-hidden="true" />
    </div>
  );
}

export default function App() {
  const { path: route, prev, rootTab, prevTab, panel, prevPanel } = useRoute();
  const appRef = useRef<HTMLDivElement>(null);
  const tab = tabForPath(route) ?? rootTab ?? 'messages';

  // Открытое в каждом разделе: уходишь в другой раздел и возвращаешься — на том же экране, а не в списке
  const savedRoute = useRef<Partial<Record<TabId, string>>>({});

  // Обработчики экранов живут дольше одного кадра (нижний слой не перерисовывается при каждой смене адреса),
  // поэтому свежие значения они берут отсюда, а не из замыкания
  const latest = useRef({ route, tab, prev, prevTab, panel });
  useLayoutEffect(() => {
    latest.current = { route, tab, prev, prevTab, panel };
  });

  const handleTabChange = useCallback((id: TabId, kind?: TransitionKind) => {
    const { route: current, tab: active } = latest.current;
    const inChat = current.startsWith('/chat/') || current === '/events';
    // У мастера создания своя цепочка шагов. Вкладка чатов всегда открывает список.
    const deep = current !== '/' && current !== `/${active}/` && !inChat && !current.startsWith('/@') && !newStepOf(current);
    // Нажатие на «Сообщения» ведёт на список чатов; открытая настройка теста закрывается
    const toRoot = current !== '/' && (id === 'messages' || current.startsWith('/@') || current === foldersPath || current === '/profile/edit' || current.startsWith('/folder/') || current.startsWith('/tests/') || current.startsWith('/tasks/')
      || Boolean(appRef.current?.querySelector('.screen[data-layer=top][data-dock-open]')));
    if (id === active && (!toRoot || current === `/${active}/`)) {
      if ((current === '/' || current === `/${active}/`) && !kind) {
        const screen = appRef.current?.querySelector('.screen[data-layer=top]');
        const list = screen?.querySelector<HTMLElement>(
          '.swipe-pager__page:not([inert]) > :is(.messages__list, .library-page__page), .profile__scroll',
        );
        list?.scrollTo({ top: 0, behavior: reducedMotion() ? 'instant' : 'smooth' });
      }
      return;
    }
    if (id !== active) savedRoute.current[active] = deep ? current : undefined;
    const dest = id === active ? '/' : savedRoute.current[id] ?? '/';
    const last = latest.current;
    // Повторное нажатие на раздел не создаёт петлю «список → карточка → список».
    if (id === active && !last.panel && ((last.prev === '/' && last.prevTab === active) || last.prev === `/${active}/`)) {
      goBack('/');
      return;
    }
    // Начинаем загрузку при выборе раздела, пока браузер снимает старый экран.
    // Ошибку импорта при рендере покажет ScreenBoundary.
    if (dest === '/' && id !== 'messages') void tabModules[id]().catch(() => {});
    keepTabbarOnNextShow();
    navigate(dest, id === active ? 'back' : kind ?? 'fade', id);
  }, []);
  useLayoutEffect(() => {
    registerTabSwitch(handleTabChange);
  }, [handleTabChange]);

  /** Настройки папки с кнопкой готовности в нижней панели; если такой папки нет, экран не строится */
  const folderScreen = (path: string, scope: FolderScope): Resolved | null => {
    const tab = scope === 'chats' ? 'messages' : scope;
    if (path === foldersPath) return page(`folders/${scope}`, <FoldersPage scope={scope} />, tab, true);
    const id = path.match(FOLDER_ROUTE)?.[1];
    if (!id || !getFolder(scope, id)) return null;
    return page(`folder/${scope}/${id}`, <FolderPage scope={scope} id={id} />, tab, true);
  };

  /** Обычный экран приложения: содержимое и нижняя панель разделов */
  const page = (key: string, node: ReactNode, at: TabId, pm = false): Resolved => ({
    key,
    pm,
    build: () => (
      <>
        <Suspense fallback={<TabLoading tab={at} />}>
          <main className="app__content">{node}</main>
        </Suspense>
        <TabBar active={at} onChange={handleTabChange} />
      </>
    ),
  });

  /** Что показывает адрес: ключ экрана и как его построить (строится один раз, пока экран на месте) */
  const resolve = (path: string, at: TabId): Resolved => {
    const section = settingsSection(path);
    if (section) return {
      key: path,
      pm: true,
      build: () => <SectionSettingsPage scope={section} onBack={() => goBack(parentOf(path) ?? '/')} />,
    };
    // Страницы группы или канала (/chat/<чат>/g…) раньше самого чата: его адрес устроен как начало этого
    const groupRoute = at === 'messages' ? groupSubOf(path) : null;
    if (groupRoute && getChat(groupRoute.chatId)) {
      const { chatId, sub } = groupRoute;
      return {
        key: `chat/${chatId}/g/${sub}`,
        pm: true,
        build: () => (
          <main className="app__content">
            <GroupScreen chatId={chatId} sub={sub} />
          </main>
        ),
      };
    }
    // Открытый чат занимает весь экран, без нижней панели разделов
    const chatRoute = at === 'messages' ? path.match(CHAT_ROUTE) : null;
    if (chatRoute) {
      const [, chatId, kind, id, subpage] = chatRoute;
      if (getChat(chatId)) {
        const test = kind === 'tests' ? LIBRARY.find((t) => t.id === id) : undefined;
        const task = kind === 'tasks' ? findLibraryTask(id) : undefined;
        if (subpage === 'tabs') {
          return {
            key: `chat/${chatId}/tabs`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatTabsPage chatId={chatId} />
              </main>
            ),
          };
        }
        if (subpage === 'profile') {
          return {
            key: `chat/${chatId}/profile`,
            pm: true,
            build: () => (
              <main className="app__content">
                <PersonProfilePage chatId={chatId} />
              </main>
            ),
          };
        }
        if (subpage === 'contact') {
          return page(`chat/${chatId}/contact`, <ContactPage chatId={chatId} />, at, true);
        }
        if (kind === 'comments') {
          return {
            key: `chat/${chatId}/comments/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatCommentsPage chatId={chatId} postId={id} />
              </main>
            ),
          };
        }
        if (kind === 'journal' || kind === 'entry') {
          return {
            key: `chat/${chatId}/${kind}/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatJournalScreen chatId={chatId} messageId={id} entry={kind === 'entry'} onAppTabChange={handleTabChange} />
              </main>
            ),
          };
        }
        if (kind === 'sent') {
          return {
            key: `chat/${chatId}/sent/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatSentTestScreen chatId={chatId} messageId={id} onAppTabChange={handleTabChange} />
              </main>
            ),
          };
        }
        if (kind === 'result') {
          return {
            key: `chat/${chatId}/result/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatResultScreen chatId={chatId} resultId={id} onAppTabChange={handleTabChange} />
              </main>
            ),
          };
        }
        if (task) {
          return {
            key: `chat/${chatId}/tasks/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatTaskScreen chatId={chatId} task={task} onAppTabChange={handleTabChange} />
              </main>
            ),
          };
        }
        if (test) {
          return {
            key: `chat/${chatId}/tests/${id}`,
            pm: true,
            build: () => (
              <main className="app__content">
                <ChatTestScreen chatId={chatId} test={test} onAppTabChange={handleTabChange} />
              </main>
            ),
          };
        }
      }
      return {
        key: subpage === 'history' ? `chat/${chatId}/history` : `chat/${chatId}`,
        pm: true,
        build: () => (
          <main className="app__content">
            <ChatPage chatId={chatId} openHistory={subpage === 'history'} onAppTabChange={handleTabChange} />
          </main>
        ),
      };
    }

    if (at === 'messages') {
      const folder = folderScreen(path, 'chats');
      if (folder) return folder;
      const join = path.match(JOIN_ROUTE);
      if (join) {
        const code = decodeURIComponent(join[1]);
        return {
          key: `join/${code}`,
          pm: true,
          build: () => (
            <main className="app__content">
              <JoinPage code={code} />
            </main>
          ),
        };
      }
      const step = newStepOf(path);
      if (step) return page(`new/${step}`, <NewChatPage step={step} />, at, true);
      // /archive: «Архив чатов» на весь экран, без нижней панели
      if (path === '/archive') {
        return {
          key: 'archive',
          pm: true,
          build: () => (
            <main className="app__content">
              <ArchivePage />
            </main>
          ),
        };
      }
      return path === '/events' ? page('events', <EventsPage />, at, true) : page('messages', <MessagesPage />, at, true);
    }
    if (at === 'tests') {
      const folder = folderScreen(path, 'tests');
      if (folder) return folder;
      // /tests/<тест>: настройка теста из раздела «Психологические тесты»
      const testId = path.match(/^\/tests\/([^/]+)/)?.[1];
      const test = testId ? LIBRARY.find((t) => t.id === testId) : undefined;
      return test ? page(`tests/${test.id}`, <TestSettings test={test} onBack={() => goBack('/tests/')} />, at, true) : page('tests', <TestsPage />, at, true);
    }
    if (at === 'tasks') {
      const folder = folderScreen(path, 'tasks');
      if (folder) return folder;
      const sharedRoute = /^\/tasks\/shared\/([^/]+)$/.exec(path);
      if (sharedRoute) return page(path, <SharedTaskVariantScreen token={sharedRoute[1]} />, at, true);
      const journalRoute = /^\/tasks\/(journal|entry|sent|result)\/([^/]+)$/.exec(path);
      if (journalRoute) {
        const [, kind, id] = journalRoute;
        const screen = kind === 'result'
          ? <ChatResultScreen chatId={FAVORITES_CHAT} resultId={id} activeTab={at} onAppTabChange={handleTabChange} />
          : kind === 'sent'
            ? <ChatSentTestScreen chatId={FAVORITES_CHAT} messageId={id} activeTab={at} onAppTabChange={handleTabChange} />
            : <ChatJournalScreen chatId={FAVORITES_CHAT} messageId={id} entry={kind === 'entry'} activeTab={at} onAppTabChange={handleTabChange} />;
        return { key: path, pm: true, build: () => <main className="app__content">{screen}</main> };
      }
      // /tasks/<задание>: настройка задания из раздела «Задания»
      const taskId = path.match(/^\/tasks\/([^/]+)/)?.[1];
      const task = taskId ? findLibraryTask(taskId) : undefined;
      return task ? page(`tasks/${task.id}`, <TaskSettings task={task} onBack={() => goBack('/tasks/')} />, at, true) : page('tasks', <TasksPage />, at, true);
    }
    if (/^\/profile\/photos(?:\/(?:albums|stories))?\/?$/.test(path)) {
      return {
        key: 'profile/photos',
        pm: true,
        build: () => <main className="app__content"><PhotoGallery /></main>,
      };
    }
    const storyRoute = path.match(/^\/profile\/photos\/stories\/folder\/([^/]+)\/?$/);
    if (storyRoute) {
      const folderId = storyRoute[1];
      return {
        key: `profile/photos/stories/folder/${folderId}`,
        pm: true,
        build: () => (
          <main className="app__content">
            <StoryArchive folderId={folderId} />
          </main>
        ),
      };
    }
    // Открытый альбом лежит отдельным экраном поверх галереи.
    const photosRoute = path.match(/^\/profile\/photos\/album\/([^/]+)\/?$/);
    if (photosRoute) {
      const albumId = photosRoute[1];
      return {
        key: `profile/photos/album/${albumId}`,
        pm: true,
        build: () => (
          <main className="app__content">
            <PhotosPage view="album" albumId={albumId} />
          </main>
        ),
      };
    }
    if (path === '/profile/edit') return page('profile/edit', <ProfileEditPage />, at, true);
    if (path.startsWith('/@')) return page(path, <ProfilePage handle={path.slice(2)} />, at, true);
    return page('profile', <ProfilePage />, at, true);
  };

  // Построенный экран переиспользуется, пока его вкладка та же: тот же элемент React не перерисовывает, и нижний слой
  // (чат под результатом, список под чатом) не работает вхолостую при каждой смене адреса
  const built = useRef(new Map<string, ReactNode>());
  const used = new Set<string>();
  const screenFor = (path: string, at: TabId = tabForPath(path) ?? tab): Screen => {
    const { key, build, pm } = resolve(path, at);
    const id = `${at}|${key}`;
    used.add(id);
    let node = built.current.get(id);
    if (node === undefined) {
      node = build();
      built.current.set(id, node);
    }
    return { key, node, pm };
  };

  const top = screenFor(route);
  // Под экраном лежит тот, откуда пришли (а при прямой ссылке — тот, куда вёл бы «назад»). У корня «назад» нет
  const underPath = route === '/' ? null : prev ?? parentOf(route);
  // «+» доступен из любой вкладки. При свайпе назад показываем исходный список.
  const underTab = prevTab ?? (underPath === '/' ? rootTab : undefined);
  let under = underPath !== null && underPath !== route ? screenFor(underPath, underTab) : null;
  if (under?.key === top.key) under = null;

  useEdgeBack(appRef, {
    enabled: under !== null,
    // Экран уже уехал за край жестом: возвращаемся без второй анимации
    onCommit: () => goBack(underPath ?? '/', 'none'),
    screenKey: top.key,
  });

  // Экраны, которых больше нет ни сверху, ни снизу, забываются
  useLayoutEffect(() => {
    built.current.forEach((_, id) => {
      if (!used.has(id)) built.current.delete(id);
    });
  });

  // Слои по порядку снизу вверх; экран держится за свой key, поэтому при переходе вглубь прежний остаётся на месте и лишь уходит вниз
  const layers = under ? [{ screen: under, top: false }, { screen: top, top: true }] : [{ screen: top, top: true }];

  return (
    <div className="app" ref={appRef}>
      <ActivityReminder />
      {layers.map(({ screen, top: onTop }) => (
        <Layer key={screen.key} top={onTop} pm={screen.pm} panel={onTop ? panel : prevPanel}>
          <ScreenBoundary profile={screen.key.startsWith('/@') || screen.key === 'profile' || screen.key === 'profile/edit'}>{screen.node}</ScreenBoundary>
        </Layer>
      ))}
    </div>
  );
}
