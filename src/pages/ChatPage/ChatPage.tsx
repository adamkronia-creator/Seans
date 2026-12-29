import { isWhiteBackground } from '../../utils/appearance';
import { CaseFeed } from '../../components/ChatCase/CaseFeed';
import { prepareRemoval } from './removeMotion';
import { createAttachmentUrl, hasDialogSaveError, retryDialogSave, takeMatch, useDialogSaveError } from '../../data/chatSession';
import { Frame } from '../../components/Frame/Frame';
import { ActionSheet } from '../../components/GroupUi/GroupUi';
import IconHistory from '../../assets/icons/solar/history.svg?react';
import { ChatEmpty } from '../../components/EmptyState/ChatEmpty';
import { prepareReaction } from './reactionMotion';
import { useChatHistory } from './useChatHistory';
import { chatDayLabel } from '../../data/groupFormat';
import { Fragment, lazy, Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../../components/Avatar/Avatar';
import { Badge } from '../../components/Badge/Badge';
import { CrossBar, CrossMenuRow, CrossSheet } from '../../components/CrossPost/CrossPost';
import { channelOf, countIn, useCommentsStore } from '../../data/comments';
import { IconCalendarMk, IconBookmarkMk, IconMenuMk, IconGearMk } from '../../components/ChatItem/ChatIcons';
import { IconBellLine, IconBellOffLine, IconHourglass, IconInfo, IconLeave, IconPenNew, IconUserPlus } from '../../components/GroupUi/GroupIcons';
import { LeaveSheet } from '../../components/GroupUi/GroupSheets';
import { Toast } from '../../components/Toast/Toast';
import { useToast } from '../../components/Toast/useToast';
import { SearchField } from '../../components/SearchField/SearchField';
import { IconSearch } from '../../components/icons';
import { ScreenSkeleton } from '../../components/Skeleton/Skeleton';
import { ChipMenu } from '../../components/FolderMenu/ChipMenu';
import { useChatTabs, type SectionId } from '../../data/chatTabs';
import { SECTION_GROUP, SECTION_ICON, SECTION_LABEL } from './chatSections';
import { Collapse } from '../../components/Collapse/Collapse';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { ChatInfo, ChatNotes, noteText, sectionText } from '../../components/ChatCase/ChatCase';
import { TabBar, type TabId } from '../../components/TabBar/TabBar';
import { materialContent, MessageBubble } from '../../components/MessageBubble/MessageBubble';
import { SentTaskSheet } from '../../components/MessageBubble/SentTaskSheet';
import { SentTestSheet } from '../../components/MessageBubble/SentTestSheet';
import { MessageInput } from '../../components/MessageInput/MessageInput';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { IconChevronDown, IconChevronUp, IconCopy, IconForward, IconReply, IconTrash } from '../../components/ChatParts/ChatIcons';
import IconUnpermanent from '../../assets/icons/solar/close-circle.svg?react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { RemoveSheet } from '../../components/Profile/ProfileSheets';
import { deleteMessages, ensureContactChat, forwardMessage, markRead, sendMessage, setBlockedMany, setMessagePinned, setMessageReaction, setMutedMany, setOpenChat, updateMessage, useChat, useChats, useMessages, useTyping } from '../../data/chatStore';
import type { PsyTest } from '../../data/tests';
import { ME, avatarOf, contactOf, firstNameOf, presenceLabel, nameOf } from '../../data/contacts';
import { can, canSendBatch, getGroup, canDeleteOthers, canInvite, canPin, canWrite, canSendMedia, leaveGroup, memberOf, myMember, myRole, subtitleOf, useGroup, useSlowLeft } from '../../data/groups';
import { NETWORK_META, planPublish, type Network } from '../../data/crosspost';
import { editCrossposts, pickedNetworks, publishPost, removeCrossposts, resetPicks, retryCrosspost, syncedNetworks } from '../../data/integrations';
import { ForwardSheet } from '../../components/ForwardSheet/ForwardSheet';
import { EMOJI_GROUPS } from '../../data/emojiSet';
import { addNote, addSection, cancelPermanent, deleteItems, deleteNotes, deleteSections, itemsWithStatus, useClientData } from '../../data/clientStore';
import type { Message } from '../../data/messages';
import { findLibraryTask, LIBRARY } from '../../data/library';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { findTaskResult } from '../../data/selfTask';
import { clientResultId, clientResultPath, linkedResultId } from '../../data/resultLinks';
import { hasTaskSettings } from '../../data/taskValues';
import { goBack, goBackBy, guardBack, navigate } from '../../router';
import { IconPinned } from '../../components/FolderMenu/FolderIcons';
import { useBackHandler } from '../../utils/backHandler';
import { copyText } from '../../utils/clipboard';
import { useSwipeBack } from '../../utils/swipeBack';
import { reducedMotion } from '../../utils/swipe';
import './ChatPage.css';

// Переписка открывается без бланков, расчётов и шкал. Их подключают только вкладки с результатами.
const loadActivities = () => import('../../components/ChatTests/ChatTests');
const ChatTests = lazy(() => loadActivities().then(m => ({ default: m.ChatTests })));
const ChatTasks = lazy(() => loadActivities().then(m => ({ default: m.ChatTasks })));
const SelfTests = lazy(() => loadActivities().then(m => ({ default: m.SelfTests })));
const SelfTasks = lazy(() => loadActivities().then(m => ({ default: m.SelfTasks })));
const ChatHistory = lazy(() => import('../../components/ChatHistory/ChatHistory').then(m => ({ default: m.ChatHistory })));

// Разделы карточки собеседника; при открытии чата виден «Диалог». Порядок и видимость вкладок настраивает пользователь (data/chatTabs.ts)

/** В «Избранном» нет истории взаимодействия: взаимодействовать не с кем */
const FAVORITES_HIDDEN: SectionId[] = ['library'];

function materialOf(m: Message) {
  if (m.test) return LIBRARY.find((t) => t.id === m.test);
  if (!m.task) return undefined;
  const result = m.testKind === 'passed' ? findTaskResult(linkedResultId(m.buttons?.[0]?.href)) : undefined;
  return findLibraryTask(m.task, result?.variant);
}

function searchText(m: Message) {
  if (!m.test && !m.task) return m.text;
  const { title } = materialContent(m, materialOf(m));
  return [title, m.text, m.record ? `Запись № ${m.record}` : ''].join('\n');
}

/**
 * Сообщения одной серии: тот же автор (в группе — тот же участник), не карточка и не сообщение с кнопками, не служебная запись,
 * разница меньше 5 минут. Посты канала каждый сами по себе
 */
function sameRun(a: Message | undefined, b: Message | undefined, kind?: 'group' | 'channel') {
  if (!a || !b || kind === 'channel' || a.service || b.service || a.from !== b.from || a.author !== b.author || a.test || b.test || a.task || b.task || a.buttons || b.buttons) return false;
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = mins(b.time) - mins(a.time);
  return d >= 0 && d < 5;
}

/** Быстрые реакции над меню сообщения; остальные — по стрелке «ещё» */
const QUICK_REACTIONS = ['❤️', '👍', '👎', '🔥', '🥰', '👏', '😁'];
/** Все реакции по стрелке: лица, жесты и символы из набора эмодзи */
const MORE_REACTIONS = [...(EMOJI_GROUPS.find((g) => g.id === 'smileys')?.emojis ?? []), ...(EMOJI_GROUPS.find((g) => g.id === 'people')?.emojis ?? []).slice(0, 40), ...(EMOJI_GROUPS.find((g) => g.id === 'symbols')?.emojis ?? []).slice(0, 0)];
const REACT_BAR_H = 48;
const REACT_GRID_H = 240;
const REACT_BAR_W = 328;
const MENU_W = 200;
const MENU_ITEM_H = 48;
/** Меню с состоянием в сетях шире: «Опубликовано в ВКонтакте» должно поместиться. Строка состояния 40, отступ между группами 16 (полоса 8 и по 4 вокруг) */
const MENU_W_STATUS = 256;
const MENU_STATUS_H = 40;
const MENU_GAP_H = 16;
/** Не ближе к краю ленты, чем поле страницы (--page-gutter), как у меню чипса */
const MENU_EDGE = 16;

/** Область под шапкой, от которой отсчитываются позиции меню сообщения и закреплённой даты. */
function feedBounds(list: HTMLElement | null) {
  if (!list) return undefined;
  const rect = list.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(list).paddingTop) || 0;
  return new DOMRect(rect.left, rect.top + inset, rect.width, rect.height - inset);
}

/** Текст плашки закреплённого: сообщение одной строкой, у карточки — её вид */
const pinPreview = (m: Message) => (m.test ? 'Тест' : m.task ? 'Задание' : m.text.replace(/\s*\n\s*/g, ' '));

/** Что в меню сообщения разрешено: в обычном чате всё (правка — только у своего текста, её определяет permsFor), в группе и канале — по правам и настройкам */
interface MenuPerms {
  reply: boolean;
  edit: boolean;
  pin: boolean;
  forward: boolean;
  copy: boolean;
  remove: boolean;
  /** Реакции, которые можно поставить; null — любые (обычный чат); пустой список — реакции выключены */
  reactions: string[] | null;
}

const FULL_PERMS: MenuPerms = { reply: true, edit: false, pin: true, forward: true, copy: true, remove: true, reactions: null };

/** В меню есть что показать: реакции или хотя бы одно действие */
const hasMenu = (p: MenuPerms) => p.reactions === null || p.reactions.length > 0 || p.reply || p.edit || p.pin || p.forward || p.copy || p.remove;

/** Меню сообщения по долгому нажатию: реакции, ответить, изменить, закрепить, переслать, копировать, удалить */
function MessageMenu({
  message,
  rect,
  bounds,
  perms,
  mine,
  onClose,
  onReply,
  onEdit,
  onHistory,
  onSaveText,
  onPin,
  onDelete,
  onReact,
  onForward,
  onCrossFailed,
  onCopy,
}: {
  message: Message;
  rect: DOMRect;
  bounds?: DOMRect;
  perms: MenuPerms;
  /** Сообщение справа (ваше в обычном чате и группе): меню встаёт по правому краю */
  mine: boolean;
  onClose: () => void;
  onReply: () => void;
  onEdit: () => void;
  onHistory?: () => void;
  onSaveText?: (target: 'notes' | 'info') => void;
  onPin: () => void;
  onDelete: () => void;
  onReact: (emoji: string) => void;
  onForward: () => void;
  /** Нажали на неудачу в строке состояния: открыть окно с причиной */
  onCrossFailed: (network: Network) => void;
  onCopy: () => void;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const keyboardMenu = useRef(false);
  useLayoutEffect(() => {
    const root = backdropRef.current;
    const opener = document.activeElement;
    if (!root || !(opener instanceof HTMLElement) || !opener.matches('[data-mid][tabindex]:focus-visible')) return;
    keyboardMenu.current = true;
    (root.querySelector<HTMLButtonElement>('[role="menuitem"]') ?? root.querySelector('button'))?.focus({ preventScroll: true });
    return () => {
      // «Ответить» и «Изменить» уже перевели фокус в редактор.
      if (root.contains(document.activeElement)) opener.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    if (more && keyboardMenu.current) backdropRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [more]);
  const navigateMenu = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!keyboardMenu.current || !['Tab', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey) ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + step + buttons.length) % buttons.length;
    buttons[next].focus();
  };
  // Закрываем исходное меню вместе с подложкой. Копия за пределами
  // чата теряла тему, позицию и прокрутку списка эмодзи.
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const node = backdropRef.current;
    if (!node || reducedMotion()) return onClose();
    const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 130, easing: 'ease-out', fill: 'forwards',
    });
    fade.onfinish = fade.oncancel = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);
  // Группы пунктов, между ними отступ: состояние в сетях | ответить, переслать, копировать | изменить, закрепить | удалить
  const statuses = message.crossposts ?? [];
  const groups = [
    [
      ...(perms.reply ? [{ label: 'Ответить', Icon: IconReply, run: onReply, danger: false }] : []),
      ...(perms.forward ? [{ label: 'Переслать', Icon: IconForward, run: onForward, danger: false }] : []),
      ...(perms.copy && message.text ? [{ label: 'Копировать', Icon: IconCopy, run: onCopy, danger: false }] : []),
    ],
    [
      ...(onHistory ? [{ label: 'История правок', Icon: IconHistory, run: onHistory, danger: false }] : []),
      ...(onSaveText ? [
        { label: 'В заметки', Icon: SECTION_ICON.notes, run: () => onSaveText('notes'), danger: false },
        { label: 'В сведения', Icon: IconInfo, run: () => onSaveText('info'), danger: false },
      ] : []),
      ...(perms.edit ? [{ label: 'Изменить', Icon: IconPenNew, run: onEdit, danger: false }] : []),
      ...(perms.pin ? [{ label: message.pinned ? 'Открепить' : 'Закрепить', Icon: IconPinned, run: onPin, danger: false }] : []),
    ],
    [...(perms.remove ? [{ label: 'Удалить', Icon: IconTrash, run: onDelete, danger: true }] : [])],
  ].filter((g) => g.length > 0);
  const items = groups.flat();
  // Блоков, между которыми отступ: состояние (если есть) и группы пунктов
  const blocks = groups.length + (statuses.length ? 1 : 0);
  const menuW = statuses.length ? MENU_W_STATUS : MENU_W;
  // Панель реакций: в группе и канале только те, что разрешил владелец, и без стрелки «ещё»; если реакции выключены, панели нет
  const quick = perms.reactions ?? QUICK_REACTIONS;
  const reactable = quick.length > 0;
  const expandable = perms.reactions === null;
  const barH = reactable ? REACT_BAR_H + 8 : 0;
  const hasList = items.length > 0 || statuses.length > 0;
  const h = items.length * MENU_ITEM_H + statuses.length * MENU_STATUS_H + Math.max(0, blocks - 1) * MENU_GAP_H + (hasList ? 8 : 0);
  const minLeft = (bounds?.left ?? 0) + MENU_EDGE;
  const right = (bounds?.right ?? window.innerWidth) - MENU_EDGE;
  const maxLeft = right - menuW;
  const left = Math.max(minLeft, Math.min(mine ? rect.right - menuW : rect.left, maxLeft));
  // 16 — поля плашки, 40 — кнопка реакции, 32 — стрелка «ещё»
  const barW = Math.min(expandable ? REACT_BAR_W : 16 + quick.length * 40, right - minLeft);
  const barLeft = Math.max(minLeft, Math.min(mine ? rect.right - barW : rect.left, right - barW));
  // Сверху вниз: панель реакций, под ней меню; весь столбик над сообщением или, если там тесно, под ним
  const topLimit = bounds?.top ?? 0;
  const bottomLimit = (bounds?.bottom ?? window.innerHeight) - MENU_EDGE;
  const available = Math.max(0, bottomLimit - topLimit);
  const stack = Math.min(available, barH + h);
  const above = rect.top - stack - 8 >= topLimit;
  const stackTop = above ? rect.top - stack - 8 : Math.min(rect.bottom + 8, bottomLimit - stack);
  const barTop = more ? Math.max(topLimit, Math.min(stackTop, bottomLimit - REACT_GRID_H)) : stackTop;
  const top = stackTop + barH;
  // Меню вырастает от пузыря: над ним — от нижнего края, под ним — от верхнего; сторону задаёт автор сообщения
  const origin = `${above ? 'bottom' : 'top'} ${mine ? 'right' : 'left'}`;
  const pick = (emoji: string) => {
    onReact(emoji);
    close();
  };
  return (
    <div
      ref={backdropRef}
      className="msg-menu__backdrop"
      data-no-swipe
      onKeyDown={navigateMenu}
      onClickCapture={(e) => { if (closing.current) e.stopPropagation(); }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}
      onContextMenu={(e) => { e.preventDefault(); close(); }}
    >
      {reactable && (
      <div
        className={`msg-react${more ? ' msg-react--more' : ''}`}
        role="group"
        aria-label="Реакции"
        style={{ '--expand-y': `${stackTop - barTop}px`, left: barLeft, top: barTop, width: barW, maxHeight: Math.min(REACT_GRID_H, available), transformOrigin: origin } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        {more ? (
          <ul className="msg-react__grid">
            {MORE_REACTIONS.map((emoji) => (
              <li key={emoji}>
                <button type="button" className={`msg-react__emoji${message.reaction === emoji ? ' msg-react__emoji--on' : ''}`} onClick={() => pick(emoji)}>
                  {emoji}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="msg-react__row">
            {quick.map((emoji) => (
              <button key={emoji} type="button" className={`msg-react__emoji${message.reaction === emoji ? ' msg-react__emoji--on' : ''}`} aria-label={`Реакция ${emoji}`} onClick={() => pick(emoji)}>
                {emoji}
              </button>
            ))}
            {expandable && (
              <button type="button" className="msg-react__more" aria-label="Все реакции" onClick={() => setMore(true)}>
                <IconChevronDown />
              </button>
            )}
          </div>
        )}
      </div>
      )}
      {!more && hasList && (
        <ul className="msg-menu" role="menu" style={{ left, top, width: menuW, maxHeight: bottomLimit - top, transformOrigin: origin }} onClick={(e) => e.stopPropagation()}>
          {statuses.length > 0 && (
            <>
              {statuses.map((c) => (
                <li key={c.network}>
                  <CrossMenuRow
                    item={c}
                    onFailed={(network) => {
                      onCrossFailed(network);
                      onClose();
                    }}
                  />
                </li>
              ))}
              {groups.length > 0 && <li className="msg-menu__gap" role="separator" aria-hidden="true" />}
            </>
          )}
          {groups.map((group, gi) => (
            <Fragment key={group[0].label}>
              {gi > 0 && <li className="msg-menu__gap" role="separator" aria-hidden="true" />}
              {group.map(({ label, Icon, run, danger }) => (
                <li key={label}>
                  <button
                    type="button"
                    role="menuitem"
                    className={`msg-menu__item${danger ? ' msg-menu__item--danger' : ''}`}
                    onClick={() => {
                      run();
                      if (run === onDelete || run === onForward) onClose();
                      else close();
                    }}
                  >
                    <Icon />
                    {label}
                  </button>
                </li>
              ))}
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}

interface SectionPageProps {
  id: Exclude<SectionId, 'messages'>;
  chatId: string;
  /** Чат «Избранное»: вместо тестов клиента показываются свои */
  favorites: boolean;
  hasClientData: boolean;
  /** Раздел сейчас на экране */
  active: boolean;
  /** Выбранные карточки заметок или сведений (null — выбора нет) и отметка карточки */
  picked: string[] | null;
  onPick: (id: string) => void;
  onCardMenu: (id: string, opener: HTMLButtonElement) => void;
  /** Напомнить клиенту о тестах или заданиях, которые ждут ответа */
  onSource: (id: string) => void;
  onRemind: (kind: 'test' | 'task', items: PsyTest[]) => void;
}

/**
 * Страница раздела, кроме переписки: содержимое и снизу панель. У «Заметок» и «Сведений» это поле ввода, как в переписке:
 * зашёл во вкладку и сразу пишешь; у остальных — панель приложения. Не перерисовывается, пока не изменились эти поля
 */
const SectionPage = memo(function SectionPage({ id, chatId, favorites, hasClientData, active, picked, onPick, onCardMenu, onRemind, onSource }: SectionPageProps) {
  if ((id === 'notes' || id === 'info') && isWhiteBackground()) {
    return <CaseFeed key={chatId + id} kind={id} chatId={chatId} active={active} selected={picked} onPick={onPick} onSource={onSource} />;
  }
  return (
    <>
      {id === 'tests' &&
        (favorites ? (
          <SelfTests onOpen={(resultId) => navigate(`/chat/${chatId}/result/${resultId}`)} />
        ) : (
          <ChatTests
            selected={picked}
            onPick={onPick}
            onCardMenu={onCardMenu}
            onRemind={(items) => onRemind('test', items)}
            hasData={hasClientData}
            onOpenTest={(testId) => navigate(`/chat/${chatId}/tests/${testId}`)}
            onOpenResult={(resultId) => navigate(clientResultPath(chatId, resultId))}
          />
        ))}
      {id === 'tasks' &&
        (favorites ? (
          <SelfTasks chatId={chatId} onOpen={(resultId) => navigate(`/chat/${chatId}/result/${resultId}`)} />
        ) : (
          <ChatTasks
            chatId={chatId}
            selected={picked}
            onPick={onPick}
            onCardMenu={onCardMenu}
            onRemind={(items) => onRemind('task', items)}
            hasData={hasClientData}
            onOpenTask={(taskId) => hasTaskSettings(taskId) && navigate(`/chat/${chatId}/tasks/${taskId}`)}
            onOpenResult={(taskId) => findClientTaskResult(clientResultId(chatId, taskId)) && navigate(clientResultPath(chatId, taskId))}
          />
        ))}
      {id === 'notes' && (
        <>
          <ChatNotes onSource={onSource} chatId={chatId} selected={picked} onPick={onPick} />
          <MessageInput draftId={'notes:' + chatId} placeholder="Напишите заметку" extras={false} active={active} onSend={(text) => void addNote(chatId, text)} />
        </>
      )}
      {id === 'info' && (
        <>
          <ChatInfo chatId={chatId} selected={picked} onPick={onPick} />
          <MessageInput draftId={'info:' + chatId} placeholder="Добавьте сведения" extras={false} active={active} onSend={(text) => void addSection(chatId, text)} />
        </>
      )}
      {id === 'library' && <ChatHistory hasData={hasClientData} />}
    </>
  );
});

interface ChatPageProps {
  openHistory?: boolean;
  chatId: string;
  /** Нажатие на кнопку нижней панели (панель видна на вкладках кроме «Сообщения») */
  onAppTabChange: (id: TabId) => void;
}

function openContact(id: string, button: HTMLButtonElement) {
  const avatar = isWhiteBackground() ? button.querySelector<HTMLElement>('.avatar') : null;
  navigate(`/chat/${id}/contact`, avatar ? 'contact-open' : 'forward', undefined, avatar ?? undefined);
}

/** Чат с собеседником. Настройка теста и результат открываются поверх него отдельными экранами (ChatScreens.tsx) */
export function ChatPage({ chatId, openHistory, onAppTabChange }: ChatPageProps) {
  // Раздел, который выбрал пользователь (нажатием на вкладку или свайпом)
  const [picked, setSection] = useState<SectionId>(openHistory ? 'library' : 'messages');
  // После первого показа новые сообщения появляются с движением, а уже лежавшие в ленте — нет (см. styles/micro.css)
  useEffect(() => {
    listRef.current?.setAttribute('data-live', '');
  }, []);

  // Тесты, задания и история пока есть только у Максима
  const hasClientData = chatId === 'maxim';
  const chat = useChat(chatId);
  // Группа или канал: участники, права и настройки лежат в data/groups.ts; у обычного диалога info нет
  const groupInfo = useGroup(chatId);
  const info = chat?.kind ? groupInfo : undefined;
  const kind = info?.kind;
  const commentStore = useCommentsStore();
  const slow = useSlowLeft(chatId);
  const [toast, say] = useToast();
  /** Напоминание клиенту: обычное сообщение в чат со списком того, что ждёт ответа */
  const remind = useCallback(
    (kind: 'test' | 'task', items: PsyTest[]) => {
      const names = items.map((t) => `«${t.title}»`).join(', ');
      const many = items.length > 1;
      const what = kind === 'test' ? (many ? 'опросники' : 'опросник') : many ? 'задания' : 'задание';
      if (chat?.blocked) return say('Сначала разблокируйте собеседника');
      sendMessage(chatId, `Напоминаю про ${what} ${names}: ${many ? 'они ждут' : kind === 'test' ? 'он ждёт' : 'оно ждёт'} вас в приложении.`);
      say(many ? 'Напоминания отправлены' : 'Напоминание отправлено');
    },
    [chatId, say, chat?.blocked],
  );
  const tabs = useChatTabs();
  // Вкладки в порядке пользователя, без скрытых им; в «Избранном» ещё и без истории; в группе и канале вкладок собеседника нет — только переписка
  // Прямая ссылка из карточки показывает даже скрытую историю до смены раздела.
  const showHistory = openHistory && picked === 'library';
  const sections = useMemo(() => {
    const all = tabs.order.filter((id) => (!tabs.hidden.includes(id) || (showHistory && id === 'library')) && !(chat?.favorites && FAVORITES_HIDDEN.includes(id)));
    return (kind ? (['messages'] as SectionId[]) : all).map((id) => ({ id, label: SECTION_LABEL[id] }));
  }, [tabs, chat?.favorites, kind, showHistory]);
  // Выбранного раздела может не быть в списке (чат сменился на «Избранное»): тогда открыта переписка
  const section: SectionId = sections.some(({ id }) => id === picked) ? picked : 'messages';
  const groups = useMessages(chatId);
  // Обновляем относительные заголовки даже в переписке без новых сообщений.
  const [, setCalendarDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    let timer: number;
    const schedule = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setCalendarDay(now.toDateString());
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(schedule, midnight.getTime() - now.getTime());
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, []);
  const typing = useTyping(chatId);
  const docked = isWhiteBackground();
  const saveFailed = useDialogSaveError(chatId);
  // Закреплённые по порядку переписки; плашка под шапкой показывает один и по нажатию переходит к нему, следующее нажатие — к предыдущему
  const pins = useMemo(() => groups.flatMap((g) => g.messages).filter((m) => m.pinned), [groups]);
  const [pinAt, setPinAt] = useState<number | undefined>(undefined);
  const pinNow = pins.length ? Math.min(pinAt ?? pins.length - 1, pins.length - 1) : 0;
  const listRef = useRef<HTMLDivElement>(null);
  const greetingRef = useRef<() => void>(null);
  const atBottom = useRef(true);
  const feedY = useRef(0);
  const prevCount = useRef(0);
  const [showDown, setShowDown] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  // Сообщение группы или канала, которое правится в поле ввода
  const [editing, setEditing] = useState<Message | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [menu, setMenu] = useState<{ message: Message; rect: DOMRect } | null>(null);
  // Карточка отправленного теста, чьи настройки показаны в окне
  const [settingsOf, setSettingsOf] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message[] | null>(null);
  // Режим выбора: id отмеченных сообщений (null — обычный режим); с ним копирование, пересылка и удаление сразу нескольких
  const [selected, setSelected] = useState<string[] | null>(null);
  // Что удаляется, ждёт подтверждения в окне: одно сообщение из меню, отмеченные при выборе (null — окна нет)
  const [removing, setRemoving] = useState<string[] | null>(null);
  // Плашка сети, куда пост не ушёл, открыта окном с причиной
  const [crossOpen, setCrossOpen] = useState<{ messageId: string; network: Network } | null>(null);
  const allChats = useChats();
  const [searchOpen, setSearchOpen] = useState(false);
  /** Плашка закрепа видна: есть закреплённые, открыты сообщения и поиск по чату закрыт */
  const pinShown = pins.length > 0 && section === 'messages' && !searchOpen;
  const [dates, setDates] = useState(false);
  const [versions, setVersions] = useState<Message>();
  const [sourceId, setSourceId] = useState<string>();
  const [query, setQuery] = useState('');
  const [searchOffset, setSearchOffset] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState<{ id: string; rect: DOMRect; opener: HTMLButtonElement } | null>(null);
  const openCardMenu = useCallback((id: string, opener: HTMLButtonElement) => {
    setCardMenu({ id, rect: opener.getBoundingClientRect(), opener });
  }, []);
  const closeCardMenu = useCallback(() => setCardMenu(null), []);
  const [menuAnchor, setMenuAnchor] = useState<{ rect: DOMRect; opener: HTMLElement } | null>(null);
  // «Поиск по чату» из боковой панели на другой вкладке: сначала едем в диалог, и только потом поиск открывается
  const searchAfterSwitch = useRef(false);

  const flat = useMemo(() => groups.flatMap((g) => g.messages), [groups]);
  const [unreadStart] = useState(() => chat?.unread && !chat.favorites
    ? flat.filter(m => m.from === 'them' && !m.service).slice(-chat.unread)[0]?.id : undefined);
  const { visible, latest, fillWindow, shiftWindow, scrollToBottom, scrollToMessage: jumpTo, visit, returnTo, restore } = useChatHistory(chatId, groups, flat, listRef);
  const [focusedMessage, setFocusedMessage] = useState<string>();
  useEffect(() => {
    if (!sourceId || section !== 'messages') return;
    const frame = requestAnimationFrame(() => {
      if (flat.some(m => m.id === sourceId)) jumpTo(sourceId);
      else say('Исходное сообщение удалено');
      setSourceId(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [sourceId, section, flat]);
  const openSource = useCallback((id: string) => {
    setSection('messages');
    setSourceId(id);
  }, []);
  const byId = useMemo(() => new Map(flat.map((m) => [m.id, m])), [flat]);
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => (q ? flat.filter((m) => searchText(m).toLowerCase().includes(q)).map((m) => m.id) : []), [flat, q]);
  const activeIdx = Math.max(0, matches.length - 1 - searchOffset);
  const activeId = matches[activeIdx];

  const hasChat = Boolean(chat);

  // В белой теме высота ленты меняется вместе с полем, клавиатурой
  // и панелью ответа. Оставляем историю на месте, если её читают выше.
  useLayoutEffect(() => {
    const feed = listRef.current;
    if (!docked || !feed) return;
    const resize = new ResizeObserver(() => {
      fillWindow();
      if (!atBottom.current) return;
      if (feed.scrollHeight - feed.clientHeight - feed.scrollTop > 0) feed.scrollTop = feed.scrollHeight;
      // При росте ленты браузер сам ограничивает scrollTop. До следующего
      // scroll клавиатура может снова подняться. Это не прокрутка читателем.
      feedY.current = feed.scrollTop;
    });
    resize.observe(feed);
    // Внутри ленты шрифт, фото или реакция могут догрузиться позднее.
    for (const group of feed.children) resize.observe(group);
    return () => resize.disconnect();
  }, [docked, visible]);

  // После прокрутки прячем только прилипшую дату, чтобы она не закрывала сообщение.
  // Положение проверяем один раз в покое, без измерений на каждом кадре.
  useEffect(() => {
    const feed = listRef.current;
    if (!feed) return;
    let timer: number;
    let stuck: HTMLElement | undefined;
    const reveal = () => {
      // Перенос строки и открытие клавиатуры не должны зажигать дату.
      stuck?.removeAttribute('data-faded');
      stuck = undefined;
      window.clearTimeout(timer);
      if (docked && feed.toggleAttribute('data-at-end', atBottom.current)) return;
      timer = window.setTimeout(() => {
        const edge = feedBounds(feed)?.top;
        if (edge === undefined) return;
        for (const day of feed.querySelectorAll<HTMLElement>('.chat__day')) {
          const y = day.getBoundingClientRect().top;
          if (y > edge + 1) break;
          if (y < edge - 1) continue;
          const group = day.parentElement;
          if (group && group.getBoundingClientRect().top < y - 1) {
            stuck = day;
            day.setAttribute('data-faded', '');
          }
          break;
        }
      }, 1000);
    };
    feed.addEventListener('scroll', reveal, { passive: true });
    const resize = new ResizeObserver(reveal);
    resize.observe(feed);
    return () => {
      window.clearTimeout(timer);
      feed.removeEventListener('scroll', reveal);
      resize.disconnect();
      stuck?.removeAttribute('data-faded');
      feed.removeAttribute('data-at-end');
    };
  }, [hasChat, chatId, docked]);

  // При повторном входе возвращаемся к сообщению, на котором остановились.
  useLayoutEffect(() => {
    const restored = restore();
    atBottom.current = !restored;
    prevCount.current = flat.length;
    if (!restored) scrollToBottom();
    setUnseen(0);
    setReplyTo(null);
    setEditing(null);
    // На узком экране загрузка шрифта может перенести название на следующую строку.
    const feed = listRef.current;
    void document.fonts.ready.then(() => {
      if (feed === listRef.current && atBottom.current) scrollToBottom();
    });
  }, [chatId]);

  // Открытый чат: входящие в нём сразу прочитаны (новое сообщение группы не копит счётчик, пока читаешь)
  useEffect(() => {
    setOpenChat(chatId);
    markRead(chatId);
    return () => setOpenChat(null);
  }, [chatId]);

  // Листая разделы, переписку не теряем: прокрутка, набранный текст и ответ остаются на месте. Закрывается только поиск
  // (кроме случая, когда в диалог перешли как раз ради поиска)
  useEffect(() => {
    const match = takeMatch(chatId);
    if (match) {
      setQuery(match);
      setSearchOffset(0);
      setSearchOpen(true);
      return;
    }
    if (searchAfterSwitch.current && section === 'messages') {
      searchAfterSwitch.current = false;
      setSearchOpen(true);
      return;
    }
    if (section !== 'messages') {
      setSearchOpen(false);
      setQuery('');
    }
  }, [chatId, section]);

  const removalMotion = useRef<ReturnType<typeof prepareRemoval>>();
  useLayoutEffect(() => {
    removalMotion.current?.();
    removalMotion.current = undefined;
  }, [flat]);
  const reactionMotion = useRef<ReturnType<typeof prepareReaction>>();
  const reactTo = (id: string, emoji: string | null) => {
    reactionMotion.current = prepareReaction(listRef.current, id, atBottom.current);
    setMessageReaction(chatId, id, emoji);
  };
  useLayoutEffect(() => {
    reactionMotion.current?.();
    reactionMotion.current = undefined;
  }, [flat]);

  // Реакция меняет высоту пузыря. Если читали последние сообщения,
  // оставляем их над полем ввода, не сдвигая историю при чтении выше.
  useLayoutEffect(() => {
    if (!docked && atBottom.current && flat.length === prevCount.current) scrollToBottom();
  }, [flat]);

  // Анимируем добавление по идентификатору, независимо от индикатора набора.
  useLayoutEffect(() => {
    const added = flat.length - prevCount.current;
    // Вставку сообщения и сброс многострочного поля показываем за один
    // кадр. Прокрутка с догоняющей анимацией здесь прятала конец текста.
    if (docked && added > 0) {
      if (flat[flat.length - 1]?.from !== 'me' && !atBottom.current) return;
      atBottom.current = true;
      scrollToBottom();
    }
    if (added <= 0 || !prevCount.current && flat.length > 1 || !listRef.current?.hasAttribute('data-live')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const m of flat.slice(-added)) {
      listRef.current.querySelector<HTMLElement>(`[data-mid="${CSS.escape(m.id)}"]`)?.animate([
        { opacity: 0, translate: '0 12px', scale: .97 }, { opacity: 1, translate: '0 0', scale: 1 },
      ], { duration: 260, easing: 'cubic-bezier(.22,.7,.25,1)' });
    }
  }, [flat]);

  // Новое сообщение: своё или когда читаешь последнее, лента едет вниз; иначе копится счётчик входящих
  const messageCount = flat.length;
  useEffect(() => {
    const added = messageCount - prevCount.current;
    prevCount.current = messageCount;
    if (added <= 0) return;
    const last = flat[flat.length - 1];
    if (last?.from === 'them' && !atBottom.current) setUnseen((n) => n + added);
    else if (!docked) scrollToBottom(prevCount.current > added);
  }, [messageCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // «Печатает…» тоже держим в поле зрения, если читаешь последнее
  useEffect(() => {
    if (!docked && typing && atBottom.current) scrollToBottom(true);
  }, [typing]);

  // Отступ меняется один раз. Сохраняем положение видимого сообщения,
  // не пересчитывая весь список на каждом кадре раскрытия закрепа.
  const lastInset = useRef<number>();
  useLayoutEffect(() => {
    const feed = listRef.current;
    if (!feed) return;
    const inset = parseFloat(getComputedStyle(feed).paddingTop);
    if (lastInset.current !== undefined && inset !== lastInset.current) {
      const delta = inset - lastInset.current;
      const from = feedY.current;
      if (atBottom.current) scrollToBottom();
      else {
        feed.scrollTop = from === 0 ? 0 : from + delta;
        const shift = feed.scrollTop - from - delta;
        if (shift && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          feed.animate([{ translate: `0 ${shift}px` }, { translate: '0 0' }], {
            duration: 260, easing: 'cubic-bezier(.22,.8,.28,1)',
          });
        }
      }
    }
    feedY.current = feed.scrollTop;
    lastInset.current = inset;
  }, [pinShown]);

  const onFeedScroll = () => {
    const el = listRef.current;
    if (!el) return;
    // Событие от предыдущей прокрутки может прийти уже после роста
    // поля. Отвязываем ленту, только когда читатель сдвинулся вверх.
    const following = docked && atBottom.current && el.scrollTop >= feedY.current;
    feedY.current = el.scrollTop;
    const d = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottom.current = latest && (d < (docked ? 8 : 80) || following);
    setShowDown(!latest || (!following && d > 240));
    shiftWindow();
    if (atBottom.current) setUnseen(0);
  };

  // Поиск: новый запрос начинает с самого свежего совпадения, переход к совпадению прокручивает к нему
  useEffect(() => {
    if (activeId) jumpTo(activeId, false);
  }, [activeId]);

  const showPin = () => {
    if (!pins.length) return;
    visit(pins[pinNow].id);
    setPinAt((pinNow - 1 + pins.length) % pins.length);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };
  // Жест «назад» при открытом поиске закрывает его, как кнопка в строке поиска
  useBackHandler(searchOpen && section === 'messages', closeSearch);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  // Системная кнопка закрывает поиск по чату
  const closeSearchNow = useRef(closeSearch);
  closeSearchNow.current = closeSearch;
  useEffect(() => (searchOpen && section === 'messages' ? guardBack(() => closeSearchNow.current()) : undefined), [searchOpen, section]);
  // Чат сменился или закрылся: панель не остаётся открытой
  useEffect(() => setMenuOpen(false), [chatId]);
  useEffect(() => setSelected(null), [chatId, section]);
  const pickCard = useCallback(
    (id: string) =>
      setSelected((now) => {
        if (!now) return [id];
        const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
        return next.length ? next : null;
      }),
    [],
  );
  const clientData = useClientData();
  const { notes: allNotes, caseSections: allSections } = clientData;
  // Тесты и задания клиента выбираются так же, как карточки заметок: отмечаются, удаляются, у постоянных заданий есть «Снять»
  const listing = !chat?.favorites && (section === 'tests' || section === 'tasks');
  const cards = section === 'notes' || section === 'info' || listing;
  const pickedPermanent = section === 'tasks' && selected ? itemsWithStatus(clientData, 'task').filter((t) => t.status === 'permanent' && selected.includes(t.id)).map((t) => t.id) : [];
  // Жест и системная «назад» при выборе сообщений выходят из выбора, а не из чата
  const cancelSelect = useCallback(() => setSelected(null), []);
  const selecting = selected !== null;
  useBackHandler(selecting, cancelSelect);
  useEffect(() => (selecting ? guardBack(cancelSelect) : undefined), [selecting, cancelSelect]);
  // Escape (на компьютере) выходит из выбора, если поверх него не открыто меню, пересылка или подтверждение: те закрывает сам Escape
  useEffect(() => {
    if (!selecting || menu || forwarding || removing) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancelSelect();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selecting, menu, forwarding, removing, cancelSelect]);

  const index = sections.findIndex((item) => item.id === section);

  // Свайп вправо в диалоге (первая страница, листать влево нечего) возвращает в список чатов, как стрелка в шапке
  useSwipeBack('.chat', index === 0 && !menuOpen && !searchOpen && !selecting, () => goBack());

  if (!chat) {
    return (
      <section className="chat">
        <EmptyState scene="search" icon={<IconSearch />} title="Чат не найден" text="Возможно, его удалили." />
      </section>
    );
  }

  // ---- Группа и канал: что можно вам, как подписаны авторы, что стоит вместо поля ввода
  const writer = !chat.blocked && canWrite(info);
  const toggleMute = () => {
    setMutedMany([chatId], !chat.muted);
    say(chat.muted ? 'Звук включён' : 'Звук отключён');
  };
  /** Подпись автора рядом с именем в группе: владелец, администратор (со своей подписью, если она есть) */
  const authorTitle = (m: Message) => {
    const mem = info && m.author ? memberOf(info, m.author) : undefined;
    return mem?.role === 'owner' ? 'владелец' : mem?.role === 'admin' ? mem.title || 'админ' : undefined;
  };
  /** Чьё сообщение: «Вы», имя участника группы или собеседника */
  const replyFrom = (m: Message) => (m.from === 'me' ? 'Вы' : kind === 'group' && m.author ? firstNameOf(m.author) : chat.name.split(' ')[0]);
  /** Фото трёх последних разных комментаторов поста: на кнопке под ним; свои комментарии от имени сообщества — с фото сообщества */
  const commentFaces = (postId: string) => {
    const seen: string[] = [];
    for (const c of [...(commentStore[`${chatId}:${postId}`] ?? [])].reverse()) if (!seen.includes(c.author)) seen.push(c.author);
    return seen.slice(0, 3).map((a) => (channelOf(a) ? getGroup(channelOf(a)!)?.avatar : avatarOf(a)));
  };
  const permsFor = (m: Message): MenuPerms => {
    const mine = m.from === 'me';
    // Править можно только свой обычный текст: карточки тестов и заданий, фото, файлы и пересланное остаются как есть
    const editable = mine && !m.image && !m.file && !m.test && !m.task && !m.forwarded && Boolean(m.text);
    if (!info) return { ...FULL_PERMS, edit: editable && writer, reply: writer };
    const channel = info.kind === 'channel';
    return {
      reply: writer,
      edit: editable && (channel ? can(info, 'postMessages') : true),
      pin: canPin(info),
      forward: !info.protectContent,
      copy: !info.protectContent && Boolean(m.text),
      remove: mine ? (channel ? can(info, 'postMessages') : true) : canDeleteOthers(info),
      reactions: info.reactions,
    };
  };
  const toggleSelected = (id: string) =>
    setSelected((now) => {
      if (!now) return now;
      const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
      return next.length ? next : null;
    });
  /** Нажатие рядом с пузырём (на кружок, в пустое место строки) отмечает строку, на уровне которой оно пришлось: строка целиком — одна мишень, как в Telegram */
  const pickByRow = (e: React.MouseEvent<HTMLUListElement>) => {
    if (e.target !== e.currentTarget) return;
    let best: { id: string; gap: number } | null = null;
    e.currentTarget.querySelectorAll<HTMLElement>(':scope > li[data-selecting]').forEach((el) => {
      const r = el.getBoundingClientRect();
      // Строку держат её границы и половина зазора до соседей (4): в зазоре выигрывает ближайшая
      const gap = Math.abs(e.clientY - (r.top + r.bottom) / 2) - r.height / 2;
      if (gap <= 4 && (!best || gap < best.gap)) best = { id: el.dataset.mid ?? '', gap };
    });
    const hit = best as { id: string } | null;
    if (hit?.id) toggleSelected(hit.id);
  };
  /** Отмеченные сообщения в порядке переписки */
  const chosen = selected ? flat.filter((m) => selected.includes(m.id)) : [];
  const canCopyMany = cards || chosen.some((m) => permsFor(m).copy);
  const canForwardMany = chosen.length > 0 && chosen.every((m) => permsFor(m).forward);
  const canRemoveMany = cards || (chosen.length > 0 && chosen.every((m) => permsFor(m).remove));
  const copyMany = () => {
    const ids = selected ?? [];
    const text = listing
      ? ''
      : cards
      ? (section === 'notes' ? allNotes.filter((n) => ids.includes(n.id)).map(noteText) : allSections.filter((x) => ids.includes(x.id)).map(sectionText)).join('\n\n')
      : chosen.filter((m) => permsFor(m).copy).map((m) => m.text).join('\n\n');
    void copyText(text).then((ok) => say(ok ? 'Скопировано' : 'Не удалось скопировать'));
    setSelected(null);
  };
  const removeTitle = (n: number) =>
    section === 'tests'
      ? n > 1 ? 'Удалить тесты?' : 'Удалить тест?'
      : section === 'tasks'
        ? n > 1 ? 'Удалить задания?' : 'Удалить задание?'
        : section === 'notes' ? (n > 1 ? 'Удалить заметки?' : 'Удалить заметку?') : section === 'info' ? 'Удалить сведения?' : n > 1 ? 'Удалить сообщения?' : 'Удалить сообщение?';
  const removeNow = () => {
    const ids = removing ?? [];
    if (cards) {
      if (listing) deleteItems(section === 'tests' ? 'test' : 'task', ids);
      else if (section === 'notes') deleteNotes(ids);
      else deleteSections(ids);
    } else {
      // Посты, вышедшие в Telegram и ВК, убираются и там (номера записей лежат в постах, поэтому до удаления из переписки)
      void removeCrossposts(chatId, ids).then((failed) => {
        if (failed.length) say(`Не удалось удалить пост в ${failed.map((n) => NETWORK_META[n].chip).join(' и ')}: удалите его там вручную`);
      });
      removalMotion.current = prepareRemoval(listRef.current, ids);
      deleteMessages(chatId, ids);
      if (replyTo && ids.includes(replyTo.id)) setReplyTo(null);
      if (editing && ids.includes(editing.id)) setEditing(null);
    }
    setRemoving(null);
    setSelected(null);
  };
  /** Названия чатов, куда ушла пересылка: для подтверждения внизу */
  const forwardedTo = (ids: string[]) =>
    ids.length === 1 ? `Переслано: ${allChats.find((c) => c.id === ids[0])?.name ?? 'чат'}` : `Переслано: ${ids.length} чатов`;
  const mmss = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  /** Названия сетей через «и»: «Telegram и ВК» */
  const netNames = (list: Network[]) => list.map((n) => NETWORK_META[n].chip).join(' и ');
  /** Пояснение в окне удаления: посты, вышедшие в сети, исчезнут и оттуда */
  const removeText = (ids: string[]) => {
    const nets = syncedNetworks(chatId, ids);
    const many = ids.length > 1;
    const base = many ? `Будет удалено: ${ids.length}. Это нельзя отменить.` : 'Удаление нельзя отменить.';
    return nets.length ? `${base} ${many ? 'Посты, вышедшие' : 'Пост, вышедший'} в ${netNames(nets)}, ${many ? 'будут удалены' : 'будет удалён'} и там.` : base;
  };
  /** Подключение сети не работает: владельца ведёт в «Подключения», остальным объясняет, кто его чинит */
  const onCrossBroken = (network: Network) => {
    if (info && myRole(info) === 'owner') navigate(`/chat/${chatId}/g/integrations`);
    else say(`${NETWORK_META[network].name}: подключение не работает. Его настраивает владелец канала`);
  };
  let composerBar: ReactNode;
  if (selecting && section === 'messages') {
    // Пока выбирают сообщения, вместо поля ввода (оно остаётся со своим черновиком) стоят действия: ответить на одно и переслать
    const replyOne = chosen.length === 1 && Boolean(permsFor(chosen[0]).reply);
    composerBar = (
      <div className="composer__select" role="toolbar" aria-label="Действия с выбранными сообщениями">
        {/* «Ответить» остаётся в разметке и сворачивается, когда выбрано несколько: «Переслать» плавно занимает его место */}
        <button
          type="button"
          className="composer__bar composer__bar--primary composer__bar--reply"
          data-hidden={replyOne ? undefined : ''}
          aria-hidden={replyOne ? undefined : true}
          tabIndex={replyOne ? undefined : -1}
          onClick={() => {
            if (docked) setEditing(null);
            setReplyTo(chosen[0]);
            setSelected(null);
          }}
        >
          <IconReply />
          Ответить
        </button>
        <button type="button" className="composer__bar composer__bar--primary" disabled={!canForwardMany} onClick={() => setForwarding(chosen)}>
          <IconForward />
          Переслать
        </button>
      </div>
    );
  } else if (chat.blocked) {
    composerBar = <button type="button" className="composer__bar" onClick={() => setBlockedMany([chatId], false)}>Разблокировать</button>;
  } else if (info && !writer) {
    composerBar =
      kind === 'channel' ? (
        <button type="button" className="composer__bar" onClick={toggleMute}>
          {chat.muted ? <IconBellLine /> : <IconBellOffLine />}
          {chat.muted ? 'Включить звук' : 'Отключить звук'}
        </button>
      ) : (
        <p className="composer__bar composer__bar--note" role="status">
          {myMember(info)?.silenced ? 'Администратор запретил вам писать' : 'Писать здесь могут только администраторы'}
        </p>
      );
  } else if (info && slow > 0) {
    composerBar = (
      <p className="composer__bar composer__bar--note" role="status">
        <IconHourglass />
        Медленный режим: {mmss(slow)}
      </p>
    );
  }

  // Tab входит в переписку один раз. После сдвига окна истории восстанавливаем
  // точку входа, даже если сообщение с фокусом вышло за пределы окна.
  const rows = docked ? visible.flatMap(group => group.messages).filter(m => !m.service) : [];
  const entry = rows.find(m => m.id === focusedMessage) ?? rows[rows.length - 1];
  // Переписка: лента и панель ввода. Меню сообщения стоит вне страниц (ему нужен весь экран, а не сдвинутая страница)
  const messagesPage = (
    <>
      <div className={docked ? 'chat__feed chat__feed--docked' : 'chat__feed'}>
        <div className="chat__messages" ref={listRef} onScroll={onFeedScroll} onFocus={docked ? e => {
          if (e.target.matches('[data-mid]:focus-visible')) setFocusedMessage(e.target.dataset.mid);
        } : undefined}>
          {groups.length === 0 && (
            <ChatEmpty
              scene="message"
              onGreet={!chat.favorites && !kind && writer ? () => greetingRef.current?.() : undefined}
              title="Пока нет сообщений"
              text={
                chat.favorites
                  ? 'Сохраняйте здесь сообщения, тесты и задания.'
                  : kind === 'channel'
                    ? writer
                      ? 'Опубликуйте первый пост — подписчики увидят его здесь.'
                      : 'В канале ещё нет публикаций.'
                    : kind || !writer
                      ? 'Здесь появятся сообщения участников.'
                      : 'Напишите сообщение или нажмите на самолётик, чтобы вставить приветствие.'
              }
            />
          )}
          {visible.map((group) => (
            <ul
              className={`chat__group${kind ? ` chat__group--${kind === 'group' ? 'grp' : 'chan'}` : ''}${selecting ? ' chat__group--selecting' : ''}`}
              key={group.label}
              onClick={selecting ? pickByRow : undefined}
            >
              <li className="chat__day">
                <span>{chatDayLabel(group.label)}</span>
              </li>
              {group.messages.map((m, i) => {
                const prev = group.messages[i - 1];
                const next = group.messages[i + 1];
                return (
                  <Fragment key={m.id}>
                  {m.id === unreadStart && <li className="chat__unread">Непрочитанные сообщения</li>}
                  <MessageBubble
                    message={m}
                    keyboardTabIndex={docked ? (m === entry ? 0 : -1) : undefined}
                    replyTarget={m.replyTo ? byId.get(m.replyTo) : undefined}
                    peerName={chat.name.split(' ')[0]}
                    peerAvatar={chat.avatar}
                    lastInRun={!sameRun(m, next, kind) || Boolean(m.pinned)}
                    joinPrev={sameRun(prev, m, kind)}
                    chatKind={kind}
                    showAuthor={!sameRun(prev, m, kind)}
                    showAvatar={!sameRun(m, next, kind)}
                    authorTitle={authorTitle(m)}
                    commentCount={kind === 'channel' && info?.comments && !m.service ? countIn(commentStore, chatId, m.id) : undefined}
                    commentFaces={kind === 'channel' && info?.comments && !m.service ? commentFaces(m.id) : undefined}
                    onOpenComments={() => navigate(`/chat/${chatId}/comments/${m.id}`)}
                    onOpenAuthor={(who, button) => {
                      const person = contactOf(who);
                      if (!person || who === ME) return;
                      ensureContactChat(person);
                      openContact(who, button);
                    }}
                    query={q}
                    activeMatch={m.id === activeId}
                    test={materialOf(m)}
                    selecting={selecting}
                    selected={Boolean(selected?.includes(m.id))}
                    onSelect={(message) => !message.service && setSelected([message.id])}
                    onReply={(message) => {
                      if (!writer || selecting || message.service) return;
                      if (docked) setEditing(null);
                      setReplyTo(message);
                    }}
                    onMenu={(message, rect) => (selecting ? toggleSelected(message.id) : hasMenu(permsFor(message)) && setMenu({ message, rect }))}
                    onReact={(m, emoji) => reactTo(m.id, emoji)}
                    onQuoteClick={visit}
                    onOpenTest={(id) => navigate(`/chat/${chatId}/tests/${id}`)}
                    onOpenJournal={(id) => navigate(`/chat/${chatId}/journal/${id}`)}
                    onOpenTask={(id) => navigate(`/chat/${chatId}/tasks/${id}`)}
                    onTestSettings={(m) => navigate(`/chat/${chatId}/sent/${m.id}`)}
                    onOpenLink={(href) => navigate(href)}
                  />
                  </Fragment>
                );
              })}
            </ul>
          ))}
          {!docked && latest && typing && (
            <ul className="chat__group chat__group--typing">
              <li className="bubble bubble--in bubble--typing" aria-label="печатает">
                <i />
                <i />
                <i />
              </li>
            </ul>
          )}
        </div>

        {returnTo && !searchOpen && (
          <button type="button" className="chat__down chat__return" data-shown="" aria-label="Вернуться к месту чтения" onClick={returnTo}>
            <IconReply />
          </button>
        )}
        {/* Кнопка всегда в разметке: появляется и прячется плавно (data-shown), скрытая не берёт фокус и касания */}
        <button type="button" className="chat__down" data-shown={showDown || unseen > 0 ? '' : undefined} aria-label="К последним сообщениям" onClick={() => scrollToBottom(true)}>
          <IconChevronDown />
          {unseen > 0 && <span className="chat__down-badge">{unseen}</span>}
        </button>
      </div>

      {docked && saveFailed && (
        <div className="chat__save-error" role="alert">
          <span>Не всё сохранено. Не обновляйте страницу.</span>
          <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => {
            retryDialogSave(chatId);
            say(hasDialogSaveError(chatId) ? 'Не удалось сохранить. Проверьте доступ и свободное место в браузере' : 'Сохранено в этой вкладке');
          }}>Повторить</button>
        </div>
      )}
      <MessageInput
        key={chatId} draftId={chatId}
        greetingRef={greetingRef}
        placeholder={kind === 'channel' ? 'Опубликовать' : 'Сообщение'}
        active={section === 'messages'}
        bar={composerBar}
        noAttach={!canSendMedia(info)}
        onAttachTest={!kind && !chat?.favorites ? (id) => navigate(`/chat/${chatId}/tests/${id}`) : undefined}
        onAttachTask={!kind && !chat?.favorites ? (id) => navigate(`/chat/${chatId}/tasks/${id}`) : undefined}
        above={kind === 'channel' && writer && !editing ? (draft) => <CrossBar chatId={chatId} text={draft} onBroken={onCrossBroken} /> : undefined}
        onSend={(text) => {
          // Правка заменяет текст, новое сообщение не появляется; «изм.» только если текст правда изменился. Вышедший в сети пост обновляется и там
          if (editing) {
            if (text && text !== editing.text) {
              updateMessage(chatId, editing.id, {
                text, edited: true, versions: [{ text: editing.text, changedAt: Date.now() }, ...(editing.versions ?? [])],
              });
              void editCrossposts(chatId, editing.id);
            }
            setEditing(null);
            return;
          }
          // Пост канала уходит ещё и в выбранные сети; не помещается в одну из них — остаётся в поле, как в Telegram
          const nets = kind === 'channel' ? pickedNetworks(chatId) : [];
          const over = planPublish({ text }, nets).filter((p) => !p.fits);
          if (over.length) {
            say(`${over.map((p) => `${NETWORK_META[p.network].chip} — до ${p.limit.toLocaleString('ru-RU')} знаков`).join(', ')}. Сократите пост или отключите сеть`);
            return false;
          }
          const id = sendMessage(chatId, text, replyTo?.id);
          if (docked && !id) return false;
          setReplyTo(null);
          if (id && nets.length) void publishPost(chatId, id, nets);
          // Выбор «Также в…» действует на один пост: следующий снова идёт по настройкам подключений
          if (kind === 'channel') resetPicks(chatId);
        }}
        onAttach={(files, caption) => {
          if (chat.blocked || !canSendMedia(info) || !canSendBatch(chatId, 1)) return 'Сейчас отправка недоступна';
          if (!canSendBatch(chatId, files.length)) return 'В медленном режиме можно отправить только одно вложение';
          let crossed = false;
          files.forEach((f, index) => {
            const url = createAttachmentUrl(f);
            // Картинка уходит фото, остальное — файлом с названием и размером; фото канала идёт и в выбранные сети, файл — только в приложении
            const photo = f.type.startsWith('image/');
            const id = sendMessage(chatId, index === 0 ? caption : '', replyTo?.id, photo ? { image: url } : { file: { name: f.name, size: f.size, url, audio: f.type.startsWith('audio/') } });
            const nets = kind === 'channel' && photo ? pickedNetworks(chatId) : [];
            if (id && nets.length) void publishPost(chatId, id, nets);
            if (kind === 'channel' && photo) crossed = true;
          });
          // Выбор сетей учтён для всех фото сразу, потом сбрасывается; файлы в сети не уходят и выбор не трогают
          setReplyTo(null);
          if (crossed) resetPicks(chatId);
        }}
        onLayoutChange={() => atBottom.current && scrollToBottom()}
        edit={editing ? { key: editing.id, text: editing.text } : undefined}
        reply={
          editing
            ? { id: editing.id, name: syncedNetworks(chatId, [editing.id]).length ? `также в ${netNames(syncedNetworks(chatId, [editing.id]))}` : '', text: editing.text.replace(/\s*\n\s*/g, ' '), edit: true }
            : replyTo
              ? { id: replyTo.id, name: replyFrom(replyTo), text: replyTo.test ? 'Тест' : replyTo.task ? 'Задание' : replyTo.text.replace(/\s*\n\s*/g, ' ') || replyTo.file?.name || (replyTo.image ? 'Фото' : '') }
              : undefined
        }
        onCancelReply={() => (editing ? setEditing(null) : setReplyTo(null))}
      />
    </>
  );

  const pages = sections.map(({ id }) => ({
    key: id,
    node:
      id === 'messages' ? (
        messagesPage
      ) : (
        <Suspense fallback={<ScreenSkeleton />}>
          <SectionPage
            id={id}
            chatId={chatId}
            favorites={Boolean(chat.favorites)}
            hasClientData={hasClientData}
            active={id === section}
            picked={id === section ? selected : null}
            onPick={pickCard}
            onCardMenu={openCardMenu}
            onSource={openSource}
            onRemind={remind}
          />
        </Suspense>
      ),
  }));

  // Подпись под именем: в диалоге — состояние собеседника, в остальных вкладках — название вкладки (чипсов разделов в шапке больше нет)
  const status = info ? subtitleOf(info) : chat.favorites ? 'Только для вас' : typing ? 'печатает…' : presenceLabel(chat);
  const subtitle = section === 'messages' ? status : (sections.find((item) => item.id === section)?.label ?? '');
  const avatar = chat.favorites ? <Avatar icon={<IconBookmarkMk />} /> : <Avatar src={chat.avatar} alt="" />;

  const changeSearch = (text: string) => {
    setQuery(text);
    setSearchOffset(0);
  };
  const moveMatch = (step: number) => {
    if (matches.length) setSearchOffset((i) => (i + step + matches.length) % matches.length);
  };
  const matchCount = q ? (matches.length ? `${activeIdx + 1} из ${matches.length}` : 'Нет') : '';

  const openSearch = () => {
    setMenuOpen(false);
    if (section === 'messages') {
      setSearchOpen(true);
    } else {
      searchAfterSwitch.current = true;
      setSection('messages');
    }
  };

  return (
    <section className="chat" data-pinned={pinShown ? '' : undefined}>
      <header className="chat__header">
        {selecting ? (
          <div key="select" className="chat__top chat__select">
            <button type="button" className="chat__action" aria-label="Отменить выбор" onClick={cancelSelect}>
              <IconBack />
            </button>
            <h1 className="chat__select-title" aria-live="polite">
              Выбрано <Badge count={cards ? (selected?.length ?? 0) : chosen.length} />
            </h1>
            <div className="chat__select-actions">
              {listing ? (
                section === 'tasks' && (
                  <button
                    type="button"
                    className="chat__action"
                    aria-label="Снять постоянное"
                    disabled={pickedPermanent.length === 0}
                    onClick={() => {
                      cancelPermanent(pickedPermanent);
                      setSelected(null);
                      say(pickedPermanent.length > 1 ? 'Задания больше не постоянные' : 'Задание больше не постоянное');
                    }}
                  >
                    <IconUnpermanent />
                  </button>
                )
              ) : (
                <button type="button" className="chat__action" aria-label="Копировать" disabled={!canCopyMany} onClick={copyMany}>
                  <IconCopy />
                </button>
              )}
              {!cards && (
                <button type="button" className="chat__action" aria-label="Переслать" disabled={!canForwardMany} onClick={() => setForwarding(chosen)}>
                  <IconForward />
                </button>
              )}
              <button type="button" className="chat__action" aria-label="Удалить" disabled={!canRemoveMany} onClick={() => setRemoving(selected)}>
                <IconTrash />
              </button>
            </div>
          </div>
        ) : searchOpen && section === 'messages' ? (
          <div key="search" className="chat__top chat__search">
            {isWhiteBackground() ? (
              <SearchField
                autoFocus
                value={query}
                placeholder="Поиск по чату"
                onChange={changeSearch}
                onClear={() => changeSearch('')}
                onDismiss={closeSearch}
                trailing={q && <span className="chat__search-count" aria-live="polite">{matchCount}</span>}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches.length) {
                    e.preventDefault();
                    moveMatch(e.shiftKey ? -1 : 1);
                  }
                }}
              />
            ) : <>
              <button type="button" className="chat__action" aria-label="Закрыть поиск" onClick={closeSearch}>
                <IconBack />
              </button>
              <label className="chat__search-field">
                <IconSearch />
                <input
                  className="chat__search-input"
                  type="search"
                  autoFocus
                  placeholder="Поиск по чату"
                  aria-label="Поиск по чату"
                  value={query}
                  onChange={(e) => changeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') closeSearch();
                    if (e.key === 'Enter') moveMatch(e.shiftKey ? -1 : 1);
                  }}
                />
                <span className="chat__search-count">{matchCount}</span>
              </label>
            </>}
            {!q && <button type="button" className="chat__action" disabled={!groups.length} aria-label="Выбрать дату" onClick={() => setDates(true)}>
              <IconCalendarMk />
            </button>}
            {q && <><button
              type="button"
              className="chat__action chat__action--small"
              aria-label="Предыдущее совпадение"
              disabled={!matches.length}
              onClick={() => moveMatch(1)}
            >
              <IconChevronUp />
            </button>
            <button
              type="button"
              className="chat__action chat__action--small"
              aria-label="Следующее совпадение"
              disabled={!matches.length}
              onClick={() => moveMatch(-1)}
            >
              <IconChevronDown />
            </button></>}
          </div>
        ) : (
          <div key="top" className="nav-row chat__top">
            <button type="button" className="chat__action" aria-label="Назад" onClick={() => goBack()}>
              <IconBack />
            </button>
            {/* Фото и имя открывают профиль собеседника (у «Избранного» профиля нет) */}
            {chat.favorites ? (
              <div className="chat__peer">
                {avatar}
                <div className="chat__who">
                  <h1 className="chat__name">{chat.name}</h1>
                  <p className="chat__status">{subtitle}</p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="chat__peer"
                aria-label={info ? `${kind === 'channel' ? 'О канале' : 'Об общем чате'}: ${chat.name}` : `Профиль: ${chat.name}`}
                onClick={(e) => info ? navigate(`/chat/${chatId}/g`) : openContact(chatId, e.currentTarget)}
              >
                {avatar}
                <div className="chat__who">
                  <h1 className="chat__name">{chat.name}</h1>
                  <p className={`chat__status${section === 'messages' && typing ? ' chat__status--typing' : ''}`}>{subtitle}</p>
                </div>
              </button>
            )}
            <button
              type="button"
              className="chat__action"
              aria-label="Меню чата"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={(e) => {
                setMenuAnchor({ rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget });
                setMenuOpen(true);
              }}
            >
              <IconMenuMk />
            </button>
          </div>
        )}
        <Collapse open={pinShown} className="chat__pin-slot">
          {pins.length > 0 && (
            <div className="chat__pin">
              <button type="button" className="chat__pin-main" onClick={showPin}>
                <span key={`title${pinNow}`} className="chat__pin-title">
                  {pins.length > 1 ? `Закреплённое сообщение #${pinNow + 1}` : 'Закреплённое сообщение'}
                </span>
                <span key={`text${pinNow}`} className="chat__pin-text">
                  {pinPreview(pins[pinNow])}
                </span>
              </button>
              {canPin(info) && (
                <button type="button" className="chat__pin-off" aria-label="Открепить" onClick={() => setMessagePinned(chatId, pins[pinNow].id, false)}>
                  <IconPinned />
                </button>
              )}
            </div>
          )}
        </Collapse>
      </header>

      <div className="chat-wallpaper">
        <SwipePager index={index} preload={!docked} pages={pages} onIndexChange={(i) => setSection(sections[i].id)} />
      </div>
      {(section === 'tests' || section === 'tasks' || section === 'library') && (
        <TabBar active="messages" onChange={onAppTabChange} />
      )}

      {cardMenu && (
        <ChipMenu
          anchor={cardMenu.rect}
          opener={cardMenu.opener}
          label="Действия с карточкой"
          onClose={closeCardMenu}
          items={[{ key: 'delete', label: 'Удалить', Icon: IconTrash, danger: true, run: () => setRemoving([cardMenu.id]) }]}
        />
      )}

      {menuOpen && menuAnchor && (
        <ChipMenu
          anchor={menuAnchor.rect}
          opener={menuAnchor.opener}
          label="Меню чата"
          className="chip-menu--chat"
          width={240}
          onClose={closeMenu}
          items={
            info
              ? [
                  { key: 'm-search', label: 'Поиск', Icon: IconSearch, run: openSearch },
                  { key: 'm-info', label: kind === 'channel' ? 'О канале' : 'Об общем чате', Icon: IconInfo, run: () => navigate(`/chat/${chatId}/g`) },
                  { key: 'm-mute', label: chat.muted ? 'Включить звук' : 'Отключить звук', Icon: chat.muted ? IconBellLine : IconBellOffLine, run: toggleMute },
                  ...(canInvite(info) ? [{ key: 'm-add', label: kind === 'channel' ? 'Добавить подписчиков' : 'Добавить пользователей', Icon: IconUserPlus, run: () => navigate(`/chat/${chatId}/g/add`) }] : []),
                  {
                    key: 'm-leave',
                    label: myMember(info)?.role === 'owner' ? (kind === 'channel' ? 'Удалить канал' : 'Удалить общий чат') : kind === 'channel' ? 'Отписаться' : 'Покинуть общий чат',
                    Icon: IconLeave,
                    danger: true,
                    gap: true,
                    run: () => setLeaving(true),
                  },
                ]
              : [
            { key: 'm-search', label: 'Поиск', Icon: IconSearch, run: openSearch },
            // Порядок меню — порядок вкладок пользователя; отступ там, где меняется смысловая группа
            ...sections.map(({ id, label }, i) => ({
              key: `m-${id}`, active: id === section,
              label,
              Icon: SECTION_ICON[id],
              gap: i > 0 && SECTION_GROUP[id] !== SECTION_GROUP[sections[i - 1].id],
              run: () => {
                setSection(id);
                setMenuOpen(false);
              },
            })),
            { key: 'm-settings', label: 'Настройки', Icon: IconGearMk, gap: true, run: () => navigate(`/chat/${chatId}/tabs`) },
          ]
          }
        />
      )}

      {menu && (
        <MessageMenu
          message={menu.message}
          rect={menu.rect}
          bounds={feedBounds(listRef.current)}
          perms={permsFor(menu.message)}
          mine={menu.message.from === 'me' && kind !== 'channel'}
          onClose={() => setMenu(null)}
          onReply={() => {
            setEditing(null);
            setReplyTo(menu.message);
          }}
          onEdit={() => {
            setReplyTo(null);
            setEditing(menu.message);
          }}
          onHistory={menu.message.versions?.length ? () => setVersions(menu.message) : undefined}
          onSaveText={!kind && !chat.favorites && menu.message.text.trim() ? target => {
            const m = menu.message;
            const source = (m.from === 'me' ? 'Вы' : chat.name) + ', ' + m.time;
            const id = target === 'notes' ? addNote(chatId, source + '\n' + m.text, m.id) : addSection(chatId, source + '\n' + m.text);
            if (id) say(target === 'notes' ? 'Сохранено в заметках' : 'Добавлено в сведения');
          } : undefined}
          onPin={() => setMessagePinned(chatId, menu.message.id, !menu.message.pinned)}
          onReact={(emoji) => reactTo(menu.message.id, emoji)}
          onForward={() => setForwarding([menu.message])}
          onCrossFailed={(network) => setCrossOpen({ messageId: menu.message.id, network })}
          onCopy={() => void copyText(menu.message.text).then((ok) => say(ok ? 'Скопировано' : 'Не удалось скопировать'))}
          onDelete={() => setRemoving([menu.message.id])}
        />
      )}

      {forwarding && (
        <ForwardSheet
          messageCount={forwarding.length}
          onClose={() => setForwarding(null)}
          onSend={(ids) => {
            forwarding.forEach((m) => {
              const title = m.test ? LIBRARY.find((t) => t.id === m.test)?.title : m.task ? findLibraryTask(m.task)?.title : undefined;
              forwardMessage(ids, m, kind === 'channel' ? chat.name : m.from === 'me' ? 'Вы' : kind === 'group' && m.author ? nameOf(m.author) : chat.name.split(' ')[0], title);
            });
            setForwarding(null);
            setSelected(null);
            say(forwardedTo(ids));
          }}
        />
      )}

      {dates && (
        <ActionSheet title="Перейти к дате" onClose={() => setDates(false)}
          actions={groups.slice().reverse().filter(group => group.messages.length > 0).map(group => ({
            key: group.label,
            label: chatDayLabel(group.label),
            run: () => {
              closeSearch();
              visit(group.messages[0].id);
            },
          }))} />
      )}
      {versions && (
        <Frame title="История правок" onClose={() => setVersions(undefined)}>
          <div className="sheet__card frame-card chat-versions">
            <section><strong>Сейчас</strong><p>{versions.text}</p></section>
            {versions.versions?.map((version, i) => <section key={i}>
              <strong>До правки {new Date(version.changedAt).toLocaleString('ru-RU')}</strong>
              <p>{version.text}</p>
            </section>)}
          </div>
        </Frame>
      )}
      {removing && (
        <RemoveSheet
          title={removeTitle(removing.length)}
          text={removeText(removing)}
          confirm="Удалить"
          onClose={() => setRemoving(null)}
          onConfirm={removeNow}
        />
      )}

      {crossOpen && byId.get(crossOpen.messageId) && (
        <CrossSheet
          chatId={chatId}
          post={byId.get(crossOpen.messageId)!}
          network={crossOpen.network}
          owner={Boolean(info && myRole(info) === 'owner')}
          onRetry={() => void retryCrosspost(chatId, crossOpen.messageId, crossOpen.network)}
          onSettings={() => navigate(`/chat/${chatId}/g/integrations`)}
          onClose={() => setCrossOpen(null)}
        />
      )}

      {leaving && info && (
        <LeaveSheet
          group={info}
          onClose={() => setLeaving(false)}
          onConfirm={() => {
            setLeaving(false);
            // Сначала экран уезжает в список (с учётом записи истории самого окна), и только потом чат исчезает из него: иначе на уходящем экране мелькнуло бы «Чат не найден»
            goBackBy(1);
            window.setTimeout(() => leaveGroup(chatId), 450);
          }}
        />
      )}

      {toast && <Toast text={toast} />}

      {settingsOf &&
        (settingsOf.task ? (
          <SentTaskSheet message={settingsOf} task={findLibraryTask(settingsOf.task)} onClose={() => setSettingsOf(null)} />
        ) : (
          <SentTestSheet message={settingsOf} test={LIBRARY.find((t) => t.id === settingsOf.test)} onClose={() => setSettingsOf(null)} />
        ))}
    </section>
  );
}
