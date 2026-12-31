import { customEmoji, customEmojiPattern, emojiRun } from '../../data/customEmoji';
import { EmojiRenderer } from '../../features/emoji/EmojiRenderer';
import { materialCover } from '../../utils/materialArt';
import { useAttachment } from '../../data/chatSession';
import { ProseText } from '../Prose/ProseText';
import Check from '../../assets/icons/solar/check.svg?react';
import { MaterialFacts } from '../LibraryCard/MaterialFacts';
import { taskApproachLabel } from '../../data/libraryMeta';
import { findSelfResult, requestPass } from '../../data/selfTest';
import { findTaskResult } from '../../data/selfTask';
import { findClientPass } from '../../data/clientRuns';
import { findClientTaskResult } from '../../data/clientTaskResults';
import { linkedResultId } from '../../data/resultLinks';
import Calendar from '../../assets/icons/solar/calendar.svg?react';
import { BLIND_FALLBACK_TITLE } from '../../data/resultMode';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useAvatarSrc } from '../../data/profile';
import { avatarOf, firstNameOf, nameOf } from '../../data/contacts';
import { DEFAULT_SENT_OPTIONS, type Message } from '../../data/messages';
import { authorColor } from '../../data/contacts';
import { Avatar } from '../Avatar/Avatar';
import { IconEye } from '../GroupUi/GroupIcons';
import type { LibraryItem } from '../../data/library';
import { IconMessages, IconReadTicks, IconTestChevron } from '../icons';
import { commentsWord } from '../../data/comments';
import { IconClock, IconReply, IconTickSingle } from '../ChatParts/ChatIcons';
import { IconPinned } from '../FolderMenu/FolderIcons';
import { reducedMotion } from '../../utils/swipe';
import { IconDownload as IconDownloadFile } from '../Profile/ProfileIcons';
import './MessageBubble.css';

// Для поиска и карточки используем одно название, включая нейтральное название слепого теста.
export function materialContent(message: Message, item?: LibraryItem, settings = message.from === 'me' && !message.toSelf) {
  const passed = message.testKind === 'passed';
  const hiddenTest = !message.task && !passed && !settings && message.testOptions?.blind;
  const title = hiddenTest ? (message.testOptions?.blindTitle ?? BLIND_FALLBACK_TITLE) : (item?.title ?? (message.task ? 'Задание' : 'Тест'));
  return { hiddenTest, title };
}

function ResultFacts({ task, id }: { task: boolean; id: string }) {
  const info = task
    ? (findTaskResult(id) ?? findClientTaskResult(id))?.info
    : findSelfResult(id)?.data.info ?? findClientPass(id);
  if (!info) return null;
  return (
    <span className="lib-card__fact-list">
      <span><Calendar aria-hidden="true" />{info.date}</span>
      <span><IconClock aria-hidden="true" />{info.duration}</span>
    </span>
  );
}

function Status({ message }: { message: Message }) {
  const s = message.status ?? 'read';
  if (s === 'sending') return <IconClock className="bubble__ticks bubble__ticks--clock" />;
  if (s === 'sent') return <IconTickSingle className="bubble__ticks bubble__ticks--single" />;
  return <IconReadTicks className="bubble__ticks" aria-hidden="true" />;
}

// Компактные счётчики не вытесняют время даже в узком пузыре.
const compactCount = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const countText = (n: number) => compactCount.format(n).replace('.', ',');

/** Подпись под сообщением: просмотры и автор поста (канал), «изм.», закреп, время и статус доставки (кроме постов канала) */
function Meta({ message, post }: { message: Message; post?: boolean }) {
  return (
    <>
      {post && message.signature && <span className="bubble__sign">{message.signature}</span>}
      {message.views !== undefined && (
        <span className="bubble__views" aria-label={`Просмотры: ${message.views}`}>
          <IconEye aria-hidden="true" />
          {countText(message.views)}
        </span>
      )}
      {message.edited && <span className="bubble__edited">изм.</span>}
      {message.pinned && <IconPinned className="bubble__pin" aria-label="Закреплено" role="img" />}
      <span className="bubble__time">{message.time}</span>
      {message.from === 'me' && !post && <Status message={message} />}
    </>
  );
}

/** Текст с подсвеченным поисковым запросом */
function Highlighted({ text, query, active }: { text: string; query: string; active: boolean }) {
  return <ProseText text={text} render={part => highlightedLine(part, query, active)} />;
}

function highlightedLine(text: string, query: string, active: boolean) {
  if (customEmojiPattern.test(text)) {
    return text.split(customEmojiPattern).map((part, i) => {
      const item = customEmoji.get(part);
      return item ? <EmojiRenderer key={i} className="bubble__inline-emoji" size={24} item={item} label={item.title} />
        : <span key={i}>{highlightPlain(part, query, active)}</span>;
    });
  }
  return highlightPlain(text, query, active);
}

function highlightPlain(text: string, query: string, active: boolean) {
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(q);
  while (at !== -1) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className={`bubble__mark${active ? ' bubble__mark--active' : ''}`}>
        {text.slice(at, at + q.length)}
      </mark>,
    );
    from = at + q.length;
    at = lower.indexOf(q, from);
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

const SWIPE_TRIGGER = 56;

const fileSize = (n: number) => (n < 1024 ? `${n} Б` : n < 1024 * 1024 ? `${Math.round(n / 1024)} КБ` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`);

function PhotoBlock({ url }: { url: string }) {
  const src = useAttachment(url);
  if (src === undefined) return <span aria-busy="true">Загрузка фото…</span>;
  return src ? <img className="bubble__img" src={src} alt="Фото" draggable={false} /> : <span>Фото недоступно</span>;
}

/** Файл в сообщении: значок, название, размер; нажатие на значок скачивает */
function FileBlock({ file }: { file: NonNullable<Message['file']> }) {
  const url = useAttachment(file.url);
  if (url === undefined) return <span aria-busy="true">{file.name}</span>;
  if (url === null) return <span>{file.name} · Файл недоступен</span>;
  if (file.audio) return <audio controls preload="metadata" className="bubble__voice" src={url} aria-label={file.name} />;
  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
  };
  return (
    <span className="bubble__file">
      <button type="button" className="bubble__file-icon" aria-label={`Скачать ${file.name}`} onClick={download}>
        <IconDownloadFile />
      </button>
      <span className="bubble__file-text">
        <span className="bubble__file-name">{file.name}</span>
        <span className="bubble__file-size">{fileSize(file.size)}</span>
      </span>
    </span>
  );
}

/**
 * Плашка реакции со счётчиком (группа и канал). Когда число меняется на глазах, плашка коротко «подпрыгивает», а цифра выезжает снизу (прибавилось)
 * или сверху (убавилось); при первом показе чата ничего не играет. Подпрыгивание начинается с текущего размера: нажатие уже сжимало плашку (utils/pressEffect.ts).
 */
function CountReaction({ emoji, n, mine, onToggle }: { emoji: string; n: number; mine: boolean; onToggle: () => void }) {
  const chip = useRef<HTMLButtonElement>(null);
  const digits = useRef<HTMLSpanElement>(null);
  const last = useRef(n);
  useEffect(() => {
    if (last.current === n) return;
    const grew = n > last.current;
    last.current = n;
    if (reducedMotion() || !chip.current || !digits.current) return;
    const from = parseFloat(getComputedStyle(chip.current).scale) || 1;
    chip.current.animate([{ scale: from }, { scale: 1.16 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    digits.current.animate([{ opacity: 0, transform: `translateY(${grew ? 8 : -8}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
  }, [n]);
  return (
    <button
      ref={chip}
      type="button"
      className={`bubble__reaction bubble__reaction--count${mine ? ' bubble__reaction--mine' : ''}`}
      aria-pressed={mine}
      aria-label={`Реакция ${emoji}: ${n}`}
      onClick={onToggle}
    >
      <span className="bubble__reaction-emoji">{emoji}</span>
      <span ref={digits} className="bubble__reaction-count">
        {countText(n)}
      </span>
    </button>
  );
}

/** Реакции под сообщением, как в Telegram: белая плашка, эмодзи и фото того, кто его поставил; у одинаковых реакций два фото рядом */
function Reaction({ message, peerAvatar, onReact, counted }: { message: Message; peerAvatar?: string; onReact?: (m: Message, emoji: string | null) => void; counted?: boolean }) {
  const myAvatar = useAvatarSrc();
  const mine = message.reaction;
  const theirs = message.theirReaction;
  // Группа и канал: плашки «эмодзи и число», нажатие ставит или снимает вашу реакцию
  if (counted) {
    const totals = new Map<string, number>(Object.entries(message.counts ?? {}));
    if (mine) totals.set(mine, (totals.get(mine) ?? 0) + 1);
    if (totals.size === 0) return null;
    return (
      <span className="bubble__reactions">
        {[...totals].map(([emoji, n]) => (
          <CountReaction key={emoji} emoji={emoji} n={n} mine={emoji === mine} onToggle={() => onReact?.(message, emoji === mine ? null : emoji)} />
        ))}
      </span>
    );
  }
  if (!mine && !theirs) return null;
  const chip = (emoji: string, avatars: Array<string | undefined>, own: boolean) => {
    const body = (
      <>
        <span className="bubble__reaction-emoji">{emoji}</span>
        <span className="bubble__reaction-faces">
          {avatars.map((src, i) => (src ? <img key={i} src={src} alt="" /> : <span key={i} className="bubble__reaction-face--empty" />))}
        </span>
      </>
    );
    return (
      <button
        key={emoji}
        type="button"
        className={`bubble__reaction${own ? ' bubble__reaction--mine' : ''}`}
        aria-pressed={own}
        aria-label={own ? `Ваша реакция ${emoji}: снять` : `Добавить реакцию ${emoji}`}
        onClick={() => onReact?.(message, own ? null : emoji)}
      >
        {body}
      </button>
    );
  };
  return (
    <span className="bubble__reactions">
      {theirs && theirs !== mine && chip(theirs, [peerAvatar], false)}
      {mine && chip(mine, mine === theirs ? [peerAvatar, myAvatar] : [myAvatar], true)}
    </span>
  );
}
const LONG_PRESS_MS = 450;
interface MessageBubbleProps {
  message: Message;
  /** Сообщение, на которое это — ответ (undefined, если удалено) */
  replyTarget?: Message;
  peerName: string;
  /** Фото собеседника: на плашке его реакции */
  peerAvatar?: string;
  /** У последнего сообщения серии скругляется внешний угол */
  lastInRun: boolean;
  joinPrev: boolean;
  query?: string;
  activeMatch?: boolean;
  test?: LibraryItem;
  onReply: (m: Message) => void;
  /** Снять свою реакцию, нажав на неё под сообщением */
  onReact?: (m: Message, emoji: string | null) => void;
  onMenu: (m: Message, rect: DOMRect) => void;
  /** Одна точка входа по Tab в переписку, между сообщениями переходят стрелками. */
  keyboardTabIndex?: 0 | -1;
  onQuoteClick: (id: string) => void;
  onOpenTest: (id: string) => void;
  onOpenTask: (id: string) => void;
  onOpenJournal?: (id: string) => void;
  /** Кнопка «Настройки теста» или «Настройки задания» под карточкой, отправленной вами */
  onTestSettings: (m: Message) => void;
  /** Нажатие на кнопку под сообщением: переход по адресу кнопки */
  onOpenLink: (href: string) => void;
  /** Группа или канал: у входящих имя и фото автора, у канала — пост вместо пузыря собеседника; реакции со счётчиками */
  chatKind?: 'group' | 'channel';
  /** Имя автора над пузырём (первое сообщение серии) */
  showAuthor?: boolean;
  /** Фото автора слева от пузыря (последнее сообщение серии) */
  showAvatar?: boolean;
  /** Подпись автора рядом с именем: «владелец», «Куратор» */
  authorTitle?: string;
  /** Нажатие на фото автора: профиль человека */
  onOpenAuthor?: (id: string, button: HTMLButtonElement) => void;
  /** Пост канала с включёнными комментариями (или картинка): под постом кнопка; число — сколько комментариев уже есть */
  commentCount?: number;
  /** Фото последних комментаторов (до трёх, новые первыми): стоят на кнопке вместо значка */
  commentFaces?: Array<string | undefined>;
  onOpenComments?: () => void;
  /** Режим выбора сообщений: кружок отметки, нажатие отмечает; selected — это сообщение выбрано */
  selecting?: boolean;
  selected?: boolean;
  /** Долгое нажатие: сразу начать выбор с этого сообщения (без него долгое нажатие открывает меню) */
  onSelect?: (m: Message) => void;
}

export function MessageBubble({
  message,
  replyTarget,
  peerName,
  peerAvatar,
  lastInRun,
  joinPrev,
  query = '',
  activeMatch = false,
  test,
  onReply,
  onReact,
  onMenu,
  keyboardTabIndex,
  onQuoteClick,
  onOpenTest,
  onOpenTask,
  onOpenJournal,
  onTestSettings,
  onOpenLink,
  chatKind,
  showAuthor = false,
  showAvatar = false,
  authorTitle,
  onOpenAuthor,
  commentCount,
  commentFaces,
  onOpenComments,
  selecting = false,
  selected = false,
  onSelect,
}: MessageBubbleProps) {
  const ref = useRef<HTMLLIElement>(null);
  // Отметка занимает свободный край напротив пузыря, не сдвигая сообщение.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!selecting || !el) return;
    const outgoing = el.matches('.bubble--out, .bubble-group--out');
    el.style.setProperty('--sel-offset', outgoing
      ? `${-el.offsetLeft}px`
      : `${el.offsetLeft + el.offsetWidth - (el.offsetParent?.clientWidth ?? 0)}px`);
    // Заливка занимает ровно половину зазора до каждого соседа: без щелей между выбранными строками и без наложения
    const r = el.getBoundingClientRect();
    const bw = 0;
    const half = (sib: Element | null, up: boolean) => {
      if (!sib?.matches('li[data-mid]')) return 4;
      const q = sib.getBoundingClientRect();
      return Math.max(0, (up ? r.top - q.bottom : q.top - r.bottom) / 2);
    };
    el.style.setProperty('--sel-t', `${Math.max(0, half(el.previousElementSibling, true) - bw)}px`);
    el.style.setProperty('--sel-b', `${Math.max(0, half(el.nextElementSibling, false) - bw)}px`);
  });
  const [dx, setDx] = useState(0);
  const gesture = useRef<{ x: number; y: number; mode: 'idle' | 'swipe' | 'cancel'; timer?: number } | null>(null);
  // Чем нажали: мышь (правая кнопка открывает меню) или палец (долгое нажатие уже выбрало сообщение, меню браузера не нужно)
  const pointerKind = useRef('touch');
  const pendingTap = useRef(false);
  // Пост канала всегда в белом стекле, как у подписчиков: свои публикации выглядят так же, как чужие
  const post = chatKind === 'channel';
  const out = message.from === 'me' && !post;
  const counted = Boolean(chatKind);
  const run = message.file || message.image || message.test || message.task ? undefined
    : emojiRun(message.text);
  const hasReaction = Boolean(run || message.reaction || message.theirReaction || message.file || (counted && message.counts && Object.keys(message.counts).length));
  // Автор входящего сообщения в группе
  const authored = chatKind === 'group' && !out && Boolean(message.author);
  const authorName = message.author ? nameOf(message.author) : '';
  const authorStyle = authored ? ({ '--author': `var(--author-${authorColor(message.author!)})` } as React.CSSProperties) : undefined;
  const authorLine = authored && showAuthor && (
    <span className="bubble__author" style={authorStyle}>
      <span className="bubble__author-name">{authorName}</span>
      {authorTitle && <span className="bubble__author-title">{authorTitle}</span>}
    </span>
  );
  const commentsOn = commentCount !== undefined && Boolean(onOpenComments);
  const commentsButton = commentsOn && (
    <button
      type="button"
      className="bubble__comments"
      onClick={(e) => {
        e.stopPropagation();
        onOpenComments?.();
      }}
    >
      {commentFaces?.length ? (
        <span className="bubble__comments-faces" aria-hidden="true">
          {commentFaces.map((src, i) => (
            <Avatar key={i} src={src} size={24} />
          ))}
        </span>
      ) : (
        <IconMessages className="bubble__comments-icon" aria-hidden="true" />
      )}
      <span className="bubble__comments-text">{commentCount ? commentsWord(commentCount) : 'Прокомментировать'}</span>
      <IconTestChevron className="bubble__comments-chevron" aria-hidden="true" />
    </button>
  );
  const authorFace = authored && showAvatar && (
    <button
      type="button"
      className="bubble__avatar"
      aria-label={`Профиль: ${nameOf(message.author!)}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpenAuthor?.(message.author!, e.currentTarget);
      }}
    >
      <Avatar src={avatarOf(message.author!)} />
    </button>
  );
  // Постоянное задание: клиенту ушло правило (сколько записей всего), а у отправленного себе считаются сделанные записи
  const permanent = message.task ? message.taskOptions?.permanent : undefined;

  const clearTimer = () => {
    if (gesture.current?.timer) window.clearTimeout(gesture.current.timer);
  };

  const onPointerDown = (e: PointerEvent) => {
    pointerKind.current = e.pointerType;
    pendingTap.current = false;
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button, a, audio')) return;
    const g: { x: number; y: number; mode: 'idle' | 'swipe' | 'cancel'; timer?: number } = { x: e.clientX, y: e.clientY, mode: 'idle', timer: 0 };
    // Выбор уже идёт: касание только отмечает, долгое нажатие не нужно
    if (!selecting) {
      g.timer = window.setTimeout(() => {
        if (gesture.current === g && g.mode === 'idle') {
          g.mode = 'cancel';
          if (onSelect) {
            // Короткий отклик, как у выбора в других мессенджерах
            try {
              navigator.vibrate?.(12);
            } catch {
              /* без вибрации */
            }
            onSelect(message);
          } else if (ref.current) {
            onMenu(message, ref.current.getBoundingClientRect());
          }
        }
      }, LONG_PRESS_MS);
    }
    gesture.current = g;
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || g.mode === 'cancel') return;
    const mx = e.clientX - g.x;
    const my = e.clientY - g.y;
    if (g.mode === 'idle') {
      if (Math.abs(my) > 10) {
        clearTimer();
        g.mode = 'cancel';
      } else if (mx > 10 && Math.abs(mx) > Math.abs(my) && !selecting) {
        clearTimer();
        g.mode = 'swipe';
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } else if (Math.abs(mx) > 10) {
        clearTimer();
        g.mode = 'cancel';
      }
    }
    if (g.mode === 'swipe') setDx(Math.max(0, Math.min(mx, 80)));
  };

  const end = () => {
    const g = gesture.current;
    clearTimer();
    if (g?.mode === 'swipe' && dx >= SWIPE_TRIGGER) onReply(message);
    gesture.current = null;
    setDx(0);
  };

  // Служебная запись: по центру, без пузыря и жестов
  if (message.service) {
    return (
      <li ref={ref} data-mid={message.id} className="chat__service">
        <span><ProseText text={message.text} /></span>
      </li>
    );
  }

  const common = {
    ref,
    'data-mid': message.id,
    tabIndex: keyboardTabIndex,
    'aria-haspopup': keyboardTabIndex !== undefined && !selecting ? true : undefined,
    'aria-keyshortcuts': keyboardTabIndex !== undefined ? 'Enter Space Shift+F10 ArrowUp ArrowDown' : undefined,
    onKeyDown: keyboardTabIndex === undefined ? undefined : (e: React.KeyboardEvent<HTMLLIElement>) => {
      // У цитаты, кнопок карточки и аудиоплеера свои клавиши.
      if (e.target !== e.currentTarget || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const rows = e.currentTarget.closest('.chat__messages')?.querySelectorAll<HTMLLIElement>('[data-mid][tabindex]');
        if (!rows) return;
        const index = Array.from(rows).indexOf(e.currentTarget);
        const next = rows[index + (e.key === 'ArrowUp' ? -1 : 1)];
        if (next) {
          e.preventDefault();
          next.focus();
        }
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.key === ' ' && !selecting && onSelect) onSelect(message);
        else onMenu(message, e.currentTarget.getBoundingClientRect());
      }
    },
    // Вправо жест здесь — ответ на сообщение, поэтому листание разделов его не перехватывает (влево листает)
    'data-swipe-lock': 'right',
    'data-selecting': selecting || undefined,
    'data-selected': selected || undefined,
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: PointerEvent) => {
      const g = gesture.current;
      pendingTap.current = g?.mode === 'idle' && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 10;
      end();
    },
    // На телефоне click после pointerup может попасть в только что открытое
    // меню. Сначала завершаем клик по сообщению, затем показываем действия.
    onClick: (e: React.MouseEvent<HTMLLIElement>) => {
      const tap = pendingTap.current || (keyboardTabIndex !== undefined && e.detail === 0);
      pendingTap.current = false;
      if (!tap || (e.target as Element).closest('button, a, audio')) return;
      onMenu(message, e.currentTarget.getBoundingClientRect());
    },
    onPointerCancel: end,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      // Палец: меню браузера приходит следом за долгим нажатием, которое уже выбрало сообщение, — его гасим
      if (pointerKind.current === 'mouse' && ref.current) onMenu(message, ref.current.getBoundingClientRect());
    },
    style: dx ? { transform: `translateX(${dx}px)` } : undefined,
  };

  const swipeHint = dx > 8 && (
    <span className="bubble__swipe" style={{ opacity: Math.min(1, dx / SWIPE_TRIGGER), left: -dx + 8 }} aria-hidden="true">
      <IconReply />
    </span>
  );

  // Карточка теста или задания: пузырь с иллюстрацией, параметрами и текстом, под ним кнопка той же ширины (как у ботов в Telegram)
  if (message.test || message.task) {
    const isTask = Boolean(message.task);
    const passed = message.testKind === 'passed';
    const link = passed ? message.buttons?.[0] : undefined;
    // Тест или задание, которое прислали вы, клиенту уже ушло: пройти его тут нечего, кнопка показывает настройки, с какими оно отправлено
    const settings = out && !passed && !message.toSelf;
    const clientTest = !isTask && !passed && !settings && (message.toSelf || message.testOptions);
    const { hiddenTest, title } = materialContent(message, test, settings);
    const material = hiddenTest ? undefined : test;
    const badge = material && (isTask ? taskApproachLabel(material.id) : material.abbr);
    const record = message.record ? `Запись № ${message.record}` : '';
    // Служебный текст результата показываем только для совпадений, которых нет в заголовке (например, «BDI»).
    const showMatch = query && !title.toLowerCase().includes(query) && !record.toLowerCase().includes(query) && message.text.toLowerCase().includes(query);
    const body = passed && test && !showMatch ? '' : message.text;
    const inlineTime = passed && !body && !hasReaction;
    return (
      <li {...common} className={`bubble-group bubble-group--card bubble-group--${out ? 'out' : 'in'}`}>
        {swipeHint}
        <div className={`bubble bubble--${out ? 'out' : 'in'} bubble--last bubble--with-buttons bubble--tcard${body ? '' : ' bubble--tcard-bare'}${activeMatch ? ' bubble--match' : ''}`}>
          {material && (
            <div className="tcard__cover">
              <img src={materialCover(material) ?? material.icon} alt="" loading="lazy" decoding="async" draggable={false} />
              {badge && <span className="tcard__badge">{badge}</span>}
            </div>
          )}
          <span className="tcard__title">
            <Highlighted text={title} query={query} active={activeMatch} />
          </span>
          {material && (
            <>
              <span className="tcard__description">{material.catalogDescription ?? material.description}</span>
              {passed ? <ResultFacts task={isTask} id={linkedResultId(link?.href)} />
                : <MaterialFacts kind={isTask ? 'task' : 'test'} item={material} />}
            </>
          )}
          {passed && (
            <span className="tcard__done">
              <Check aria-hidden="true" />
              {record ? <Highlighted text={record} query={query} active={activeMatch} /> : isTask ? 'Задание выполнено' : 'Тест пройден'}
              {inlineTime && <span className="bubble__meta"><Meta message={message} post={post} /></span>}
            </span>
          )}
          {body && (
            <p className="tcard__body">
              <Highlighted text={body} query={query} active={activeMatch} />
              {!hasReaction && (
                <span className="bubble__meta bubble__meta--ghost" aria-hidden="true">
                  <Meta message={message} post={post} />
                </span>
              )}
            </p>
          )}
          {hasReaction ? (
            <div className="bubble__foot bubble__foot--text">
              <Reaction message={message} peerAvatar={peerAvatar} onReact={onReact} counted={counted} />
              <span className="bubble__meta bubble__meta--foot">
                <Meta message={message} post={post} />
              </span>
            </div>
          ) : !inlineTime && (
            <span className="bubble__meta">
              <Meta message={message} post={post} />
            </span>
          )}
        </div>
        <ul className="bubble-buttons">
          <li>
            <button
              type="button"
              className="bubble-button"
              onClick={() => {
                if (permanent && onOpenJournal) return onOpenJournal(message.id);
                if (settings) return onTestSettings(message);
                if (link) return onOpenLink(link.href);
                if (isTask) {
                  return message.toSelf || (!passed && message.taskOptions) ? onTestSettings(message) : onOpenTask(message.task!);
                }
                if (clientTest) {
                  requestPass({ ...DEFAULT_SENT_OPTIONS, ...message.testOptions, toSelf: message.toSelf, runKey: 'sent:' + message.test + ':' + message.id, testId: message.test!, message: message.text });
                }
                onOpenTest(message.test!);
              }}
            >
              {permanent && onOpenJournal ? 'Открыть журнал' : settings ? (isTask ? 'Настройки задания' : 'Настройки теста') : passed ? (message.record ? 'Открыть запись' : 'Посмотреть результат') : 'Пройти'}
            </button>
          </li>
        </ul>
      </li>
    );
  }

  // Сообщение с кнопками (как у ботов в Telegram): пузырь и под ним кнопки той же ширины
  if (message.buttons?.length) {
    return (
      <li {...common} className={`bubble-group bubble-group--${out ? 'out' : 'in'}`}>
        {swipeHint}
        {authorFace}
        <div className={`bubble bubble--${out ? 'out' : 'in'} bubble--last bubble--with-buttons${activeMatch ? ' bubble--match' : ''}`}>
          {authorLine}
          <Highlighted text={message.text} query={query} active={activeMatch} />
          <span className="bubble__meta bubble__meta--ghost" aria-hidden="true">
            <Meta message={message} post={post} />
          </span>
          <span className="bubble__meta">
            <Meta message={message} post={post} />
          </span>
        </div>
        <ul className="bubble-buttons">
          {message.buttons.map((button) => (
            <li key={button.href}>
              <button type="button" className="bubble-button" onClick={() => onOpenLink(button.href)}>
                {button.label}
              </button>
            </li>
          ))}
        </ul>
      </li>
    );
  }

  // Фото: пузырь по размеру картинки с узкой каймой, подпись под ней; внизу плашка реакций слева и время справа
  if (message.image) {
    return (
      <li
        {...common}
        className={`bubble bubble--photo bubble--${out ? 'out' : 'in'}${joinPrev ? ' bubble--joined-prev' : ''}${lastInRun ? ' bubble--last' : ''}${activeMatch ? ' bubble--match' : ''}`}
      >
        {swipeHint}
        {authorFace}
        {message.forwarded && <span className="bubble__fwd bubble__fwd--photo">Переслано от {message.forwarded}</span>}
        <PhotoBlock url={message.image} />
        {message.text && (
          <p className="bubble__caption">
            <Highlighted text={message.text} query={query} active={activeMatch} />
          </p>
        )}
        <div className="bubble__foot">
          <Reaction message={message} peerAvatar={peerAvatar} onReact={onReact} counted={counted} />
          <span className="bubble__meta bubble__meta--foot">
            <Meta message={message} post={post} />
          </span>
        </div>
        {commentsButton}
      </li>
    );
  }

  return (
    <li
      {...common}
      className={`bubble bubble--${out ? 'out' : 'in'}${run && !message.replyTo && !message.forwarded && !chatKind ? ' bubble--emoji' : ''}${joinPrev ? ' bubble--joined-prev' : ''}${lastInRun ? ' bubble--last' : ''}${activeMatch ? ' bubble--match' : ''}`}
    >
      {swipeHint}
      {authorFace}
      {authorLine}
      {message.replyTo && (
        <button type="button" className="bubble__quote" onClick={() => replyTarget && onQuoteClick(replyTarget.id)}>
          <span className="bubble__quote-name">{replyTarget ? (replyTarget.from === 'me' ? 'Вы' : chatKind === 'group' && replyTarget.author ? firstNameOf(replyTarget.author) : peerName) : 'Сообщение'}</span>
          <span className="bubble__quote-text">{replyTarget ? replyTarget.text.replace(/\s*\n\s*/g, ' ') || replyTarget.file?.name || (replyTarget.image ? 'Фото' : replyTarget.task ? 'Задание' : 'Тест') : 'Сообщение удалено'}</span>
        </button>
      )}
      {message.forwarded && <span className="bubble__fwd">Переслано от {message.forwarded}</span>}
      {message.file && <FileBlock file={message.file} />}
      {run ? <div className="bubble__emoji-run" data-count={run.length}>
        {run.map((value, i) => <EmojiRenderer key={i} value={value} size={run.length === 1 ? 144 : run.length === 2 ? 64 : 48} glyphClass="bubble__single-emoji" />)}
      </div>
        : <Highlighted text={message.text} query={query} active={activeMatch} />}
      {(hasReaction || commentsOn) && (
        <div className="bubble__foot bubble__foot--text">
          <Reaction message={message} peerAvatar={peerAvatar} onReact={onReact} counted={counted} />
          <span className="bubble__meta bubble__meta--foot">
            <Meta message={message} post={post} />
          </span>
        </div>
      )}
      {commentsButton}
      {!hasReaction && !commentsOn && (
        <>
          {/* Невидимая копия резервирует место под время в конце последней строки */}
          <span className="bubble__meta bubble__meta--ghost" aria-hidden="true">
            <Meta message={message} post={post} />
          </span>
          <span className="bubble__meta">
            <Meta message={message} post={post} />
          </span>
        </>
      )}
    </li>
  );
}
