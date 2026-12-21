import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../Avatar/Avatar';
import { getChat, useChat, useChats } from '../../data/chatStore';
import { useFolderSections, useFolders } from '../../data/folders';
import { canWrite, getGroup } from '../../data/groups';
import { useAvatarSrc } from '../../data/profile';
import { roleOf } from '../../data/roles';
import { transition } from '../../utils/transition';
import { navigate } from '../../router';
import Link from '../../assets/icons/solar/link-minimalistic-2.svg?react';
import { copyText } from '../../utils/clipboard';
import { Toast } from '../Toast/Toast';
import { useToast } from '../Toast/useToast';
import { useTabAction } from '../TabBar/useTabAction';
import { useFloatingSearch } from '../../utils/floatingRow';
import { IconShareLine } from '../GroupUi/GroupIcons';
import { Frame } from '../Frame/Frame';
import { SearchField } from '../SearchField/SearchField';
import { Chip } from '../Chip/Chip';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { useSheet } from '../EditSheet/useSheet';
import { SwipePager } from '../SwipePager/SwipePager';
import { useChipPill } from '../../utils/useChipPill';
import { pinSheetForExit } from '../../utils/exitAnimation';
import { normalize } from '../../utils/ruText';
import { Badge } from '../Badge/Badge';
import { CHATS } from '../../data/chats';
import { SELF_ID } from './TestActions';
import './SendSheet.css';

/** Сколько заполняется обводка кнопки: пока она идёт, отправку можно отменить */
export const SEND_MS = 3000;

type State = 'idle' | 'sending' | 'sent';

interface DeliveryProps {
  batch?: never;
  /** Что отправляем: «тест» или «задание» (для подписей) */
  noun: string;
  /** Ссылка на тест или задание: её копируют и отправляют через системное «Поделиться» */
  url?: string;
  /** Название — для системного «Поделиться» */
  title: string;
  /** Чат, из которого открыты настройки: его строка идёт первой */
  chatId?: string;
  /** Обводка заполнилась: отправить получателю */
  onDeliver: (chatId: string) => void;
  linkError?: boolean;
  /** Пройти самому: окно закрывается, открывается прохождение */
  onPass: () => void;
  passLabel?: string;
  onClose: () => void;
}

type SendSheetProps = DeliveryProps | {
  noun: string;
  onClose: () => void;
  batch: { initial: string[]; onContinue: (ids: string[]) => void };
};

/**
 * «Отправить»: получатели в виде строк «выбранных чатов» (фото, имя, роль), справа кнопка «Отправить». Нажатие запускает обводку кнопки,
 * надпись меняется на «Отменить»; когда обводка заполнилась, отправка идёт, под именем «Отправлено», а кнопка становится «Открыть чат».
 * Закрытое окно отменяет незавершённую отправку. Нижние действия остаются за пределами прокрутки списка.
 */
export function SendSheet(props: SendSheetProps) {
  const { noun, batch, onClose } = props;
  const isBatch = Boolean(batch);
  const dockId = useId();
  const delivery = batch ? undefined : props;
  const { url, title, chatId, onDeliver, linkError } = delivery ?? {};
  const [picked, setPicked] = useState(batch?.initial ?? []);
  const sheet = useRef<HTMLDivElement>(null);
  const timers = useRef<Record<string, number>>({});
  const dismiss = () => {
    const panel = sheet.current;
    const overlay = panel?.parentElement;
    if (overlay?.classList.contains('is-leaving')) return;
    Object.values(timers.current).forEach((timer) => window.clearTimeout(timer));
    if (!panel || !overlay || overlay.hasAttribute('data-no-exit') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }

    pinSheetForExit(overlay);
    overlay.setAttribute('data-no-exit', '');
    overlay.classList.add('is-leaving');
    overlay.inert = true;
    const animations = [...overlay.getAnimations(), ...panel.getAnimations()];
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (overlay.isConnected) onClose();
    });
  };
  useSheet(dismiss);
  useLayoutEffect(() => {
    const panel = sheet.current;
    const screen = document.querySelector('.screen[data-layer="top"]');
    const anchor = screen?.querySelector(isBatch ? '.catalog-library .screen-header__chips' : '.test-feed__bar, .test-settings__header');
    if (!panel || !anchor) return;
    const alignTop = () => {
      const bounds = anchor.getBoundingClientRect();
      panel.style.setProperty('--sheet-top', `${isBatch ? bounds.top : bounds.bottom}px`);
    };
    const observer = new ResizeObserver(alignTop);
    if (anchor.parentElement) observer.observe(anchor.parentElement);
    if (anchor.previousElementSibling) observer.observe(anchor.previousElementSibling);
    observer.observe(anchor);
    window.addEventListener('resize', alignTop);
    alignTop();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', alignTop);
    };
  }, [isBatch]);
  const myAvatar = useAvatarSrc();
  const chats = useChats();
  const origin = useChat(chatId ?? '');
  const folders = useFolders('chats');
  const sectionOrder = useFolderSections('chats');
  const [folder, setFolder] = useState('all');
  const clients = batch ? CHATS.filter((c) => c.category === 'clients') : undefined;
  const sections = sectionOrder.flatMap<{ id: string; name: string; ids: readonly string[] | null; muted?: boolean; color?: string; ink?: string; badge?: string }>((id) => {
    if (id === 'all') return [{ id, name: 'Все', ids: null }];
    const section = folders.find((item) => item.id === id);
    if (!section || (clients && !clients.some((c) => section.ids.includes(c.id)) && !section.ids.includes(SELF_ID))) return [];
    return [section];
  });
  const index = Math.max(0, sections.findIndex(({ id }) => id === folder));
  const folderKey = sections.map(({ id }) => id).join('|');
  const { row: folderRow, onPosition } = useChipPill(folderKey);

  const candidates = origin && !chats.some(({ id }) => id === origin.id) ? [...chats, origin] : chats;
  const rows = [
    { id: SELF_ID, name: 'Себе', note: 'Избранное', avatar: myAvatar },
    ...(clients ?? candidates)
      .filter((c) => !c.favorites && !c.blocked && (!c.archived || c.id === chatId) && canWrite(getGroup(c.id)))
      .map((c) => ({ id: c.id, name: c.name, note: roleOf(c), avatar: c.avatar })),
  ];
  if (chatId) rows.sort((a, b) => Number(b.id === chatId) - Number(a.id === chatId));
  const [query, setQuery] = useState('');
  const { search, collapsed, sync } = useFloatingSearch(sheet);
  useLayoutEffect(() => {
    if (isBatch) return;
    const active = sheet.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) .send-sheet__recipients');
    sync(active ?? null);
  }, [isBatch, folderKey, index, query, sync]);
  const [state, setState] = useState<Record<string, State>>({});
  const deliver = useRef(onDeliver);
  deliver.current = onDeliver;
  useEffect(() => () => Object.values(timers.current).forEach((t) => window.clearTimeout(t)), []);

  const set = (id: string, next: State) => setState((s) => ({ ...s, [id]: next }));
  const start = (id: string) => {
    if (timers.current[id] !== undefined) return;
    set(id, 'sending');
    timers.current[id] = window.setTimeout(() => {
      delete timers.current[id];
      const chat = getChat(id);
      if (id !== SELF_ID && (!chat || chat.blocked || !canWrite(getGroup(id)))) {
        set(id, 'idle');
        return;
      }
      deliver.current?.(id);
      set(id, 'sent');
    }, SEND_MS);
  };
  const cancel = (id: string) => {
    window.clearTimeout(timers.current[id]);
    delete timers.current[id];
    set(id, 'idle');
  };
  const [notice, notify] = useToast();
  const copy = () => {
    if (url) void copyText(url).then(ok => notify(ok ? 'Ссылка скопирована' : 'Не удалось скопировать'));
  };
  const share = () => {
    if (!url) return;
    if (typeof navigator.share === 'function') {
      void navigator.share({ title, url }).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) copy();
      });
    } else {
      copy();
    }
  };

  const action = (id: string): ReactNode => {
    const s = state[id] ?? 'idle';
    if (s === 'sent') {
      return (
        <button type="button" className="send-row__button send-row__button--open" onClick={() => {
          onClose();
          navigate(`/chat/${id}`);
        }}>
          <span className="send-row__open-label">Открыть чат</span>
        </button>
      );
    }
    if (s === 'sending') {
      return (
        <button type="button" className="send-row__button send-row__button--sending" onClick={() => cancel(id)}>
          <svg className="send-row__ring" aria-hidden="true">
            <rect pathLength="1" style={{ animationDuration: `${SEND_MS}ms` }} />
          </svg>
          Отменить
        </button>
      );
    }
    return (
      <button type="button" className="send-row__button" onClick={() => start(id)}>
        Отправить
      </button>
    );
  };

  const q = normalize(query);
  const found = q ? rows.filter((row) => normalize(row.name).includes(q)) : rows;
  const pages = sections.map(({ id, ids }, tab) => {
    const members = ids && new Set(ids);
    const shown = members ? found.filter((row) => members.has(row.id)) : found;
    return {
      key: id,
      node: (
        <div className="send-sheet__recipients" data-sheet-scroll
          onScroll={!batch && tab === index ? (event) => sync(event.currentTarget) : undefined}>
          <ul className="send-list" aria-label={`Кому отправить ${noun}`}>
            {shown.map((r) => {
              const sent = state[r.id] === 'sent';
              const content = (
                <>
                  <Avatar src={r.avatar} alt="" size={48} />
                  <span className="send-row__text">
                    <span className="send-row__name">{r.name}</span>
                    <span className={`send-row__note${sent ? ' send-row__note--sent' : ''}`}>{sent ? 'Отправлено' : r.note}</span>
                  </span>
                </>
              );
              const selected = picked.includes(r.id);
              return (
                <li key={r.id} className="send-row">
                  {batch ? (
                    <button type="button" className="send-row send-row__pick" aria-pressed={selected}
                      onClick={() => setPicked((ids) => ids.includes(r.id) ? ids.filter((id) => id !== r.id) : [...ids, r.id])}>
                      {content}
                      <span className="send-row__choice" aria-hidden="true" />
                    </button>
                  ) : <>{content}{action(r.id)}</>}
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="send-empty">{q ? 'Никого не нашли' : 'В этой папке нет доступных чатов'}</p>}
        </div>
      ),
    };
  });

  return (
    <SheetOverlay onClose={dismiss}>
      <div ref={sheet} className="sheet send-sheet" aria-owns={delivery ? dockId : undefined} data-with-tabs={delivery ? '' : undefined} role="dialog" aria-modal="true" aria-label={batch ? 'Выберите получателей' : 'Отправить'}>
        <div className="send-sheet__filters sheet-menu-search">
          <div className="send-sheet__search" ref={search} {...({ inert: collapsed ? '' : undefined } as object)}>
            <SearchField value={query} onChange={setQuery} placeholder="Поиск чатов" onClear={() => setQuery('')} />
          </div>
          <div className="screen-header__chips send-sheet__folders" role="group" aria-label="Папки чатов" ref={folderRow} data-hscroll>
            <span className="chips-pill" aria-hidden="true" />
            {sections.map(({ id, name, ids, muted, color, ink, badge }, tab) => {
              const members = ids && new Set(ids);
              const count = batch ? rows.filter((row) => !members || members.has(row.id)).length : chats.filter((chat) => !chat.archived && !chat.favorites && chat.unread > 0 && (!members || members.has(chat.id))).length;
              return <Chip key={id} follow tone="chat" active={tab === index} count={count} muted={muted}
                paint={{ color, ink, badge }} onClick={() => setFolder(id)}>{name}</Chip>;
            })}
          </div>
        </div>
        <div className="send-sheet__content">
          <SwipePager key={folderKey} className="send-sheet__pager" onPosition={onPosition} index={index} pages={pages} onIndexChange={(tab) => setFolder(sections[tab].id)} />
          {linkError && <p className="task-hint send-tools__error" role="status">Не удалось подготовить ссылку на вариант</p>}
          {batch && (
            <div className="sheet__footer send-sheet__batch">
              <button type="button" className="sheet__button" onClick={dismiss}>Отмена</button>
              <button type="button" className="sheet__button sheet__button--primary" disabled={!picked.length} onClick={() => batch.onContinue(picked)}>
                Далее <Badge count={picked.length} variant="inverse" showZero />
              </button>
            </div>
          )}
        </div>
      </div>
      {delivery && (
        <SendDock id={dockId} delivery={delivery} copy={copy} share={share} notice={notice} />
      )}
    </SheetOverlay>
  );
}

/** Панель вне движущегося листа. При перетаскивании окна вкладки остаются на месте. */
function SendDock({ id, delivery, copy, share, notice }: {
  id: string;
  delivery: DeliveryProps; copy: () => void; share: () => void; notice: string | null;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({
    icon: 'play', label: delivery.passLabel ?? 'Пройти', host, disabled: false,
    onClick: () => {
      // Закрытие и открытие инструкции идут одним переходом, без промежуточного самолётика.
      host?.parentElement?.setAttribute('data-no-exit', '');
      transition(delivery.onPass, 'forward');
    },
    onLeave: delivery.onClose,
  });

  return (
    <div id={id} ref={setHost} className="send-sheet__dock action-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" aria-label="Скопировать ссылку" disabled={!delivery.url} onClick={copy}>
          <Link aria-hidden="true" />Ссылка
        </button>
        <button type="button" disabled={!delivery.url} onClick={share}>
          <IconShareLine aria-hidden="true" />Поделиться
        </button>
      </div>
      {notice && <Toast text={notice} className="test-settings__toast--cta" />}
    </div>
  );
}

/** «Просмотр»: то, что увидит клиент, с вкладками «Начало / В процессе / Конец» */
export function PreviewSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Frame title={`Просмотр: ${title}`} bare onClose={onClose}>
      {children}
    </Frame>
  );
}
