import { RecipientPager } from './RecipientPager';
import { isWhiteBackground } from '../../utils/appearance';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../Avatar/Avatar';
import { getChat, useChat, useChats } from '../../data/chatStore';
import { useFolder, useFolderSections, useFolders, type FolderPaint } from '../../data/folders';
import { canWrite, getGroup } from '../../data/groups';
import { useAvatarSrc } from '../../data/profile';
import { recipientStatus } from '../../data/contacts';
import { navigate } from '../../router';
import Link from '../../assets/icons/solar/link-minimalistic-2.svg?react';
import { copyText } from '../../utils/clipboard';
import { Toast } from '../Toast/Toast';
import { useToast } from '../Toast/useToast';
import { useTabAction } from '../TabBar/useTabAction';
import { IconShareLine } from '../GroupUi/GroupIcons';
import { ConfirmSheet, Frame } from '../Frame/Frame';
import { Chip } from '../Chip/Chip';
import { SheetOverlay } from '../EditSheet/SheetOverlay';
import { pinSheetForExit } from '../../utils/exitAnimation';
import { normalize } from '../../utils/ruText';
import { SELF_ID } from '../../data/chats';

/** Сколько заполняется обводка кнопки: пока она идёт, отправку можно отменить */
const SEND_MS = 3000;

type State = 'idle' | 'sending' | 'sent';

interface DeliveryProps {
  fromLibrary?: boolean;
  /** Что отправляем: «тест» или «задание» (для подписей) */
  noun: string;
  /** Ссылка на тест или задание: её копируют и отправляют через системное «Поделиться» */
  url?: string;
  /** Название — для системного «Поделиться» */
  title?: string;
  /** Чат, из которого открыты настройки: его строка идёт первой */
  chatId?: string;
  /** Обводка заполнилась: отправить получателю */
  onDeliver: (chatId: string) => string | boolean | undefined;
  linkError?: boolean;
  shareVariant?: boolean;
  /** Пройти самому: окно закрывается, открывается прохождение */
  onPass?: () => void;
  passLabel?: string;
  onClose: () => void;
}

/**
 * «Отправить»: получатели в виде строк «выбранных чатов» (фото, имя, роль), справа кнопка «Отправить». Нажатие запускает обводку кнопки,
 * надпись меняется на «Отменить»; когда обводка заполнилась, отправка идёт, под именем «В демочате», а кнопка становится «Открыть чат».
 * Пока идёт отсчёт, перед выходом уточняем, отменять ли отправку. Нижние действия остаются за пределами прокрутки списка.
 */
export function SendSheet(delivery: DeliveryProps) {
  const { noun, fromLibrary, onClose, url, title, chatId, onDeliver, linkError } = delivery;
  const dockId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const timers = useRef<Record<string, number>>({});
  const [paused, setPaused] = useState<{ ids: string[]; leave: () => void }>();
  const deferLeave = (leave: () => void) => {
    if (paused) return true;
    const ids = Object.keys(timers.current);
    if (!ids.length) return false;
    for (const id of ids) window.clearTimeout(timers.current[id]);
    timers.current = {};
    // Если окно уже сдвинуто свайпом, возвращаем его под подтверждение.
    const panel = sheet.current;
    panel?.style.removeProperty('transform');
    panel?.parentElement?.style.removeProperty('--sheet-dim');
    panel?.parentElement?.removeAttribute('data-no-exit');
    setPaused({ ids, leave });
    return true;
  };
  const dismiss = () => {
    const panel = sheet.current;
    const overlay = panel?.parentElement;
    if (overlay?.classList.contains('is-leaving')) return;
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
  useLayoutEffect(() => {
    const panel = sheet.current;
    const screen = document.querySelector('.screen[data-layer="top"]');
    const anchor = screen?.querySelector(fromLibrary ? '.catalog-library .screen-header__chips' : '.test-feed__bar');
    if (!panel || !anchor) return;
    const alignTop = () => {
      const bounds = anchor.getBoundingClientRect();
      panel.style.setProperty('--sheet-top', `${fromLibrary ? bounds.top : bounds.bottom}px`);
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
  }, [fromLibrary]);
  const myAvatar = useAvatarSrc();
  const chats = useChats();
  // После отправки чат поднимается в общем списке. До закрытия окна сохраняем
  // порядок строк, но продолжаем получать актуальные имена и ограничения.
  const [recipientOrder] = useState(() => new Map(chats.map((chat, i) => [chat.id, i])));
  const origin = useChat(chatId ?? '');
  const all = useFolder('chats', 'all');
  const folders = useFolders('chats');
  const sectionOrder = useFolderSections('chats');
  const [folder, setFolder] = useState('all');
  const sections = sectionOrder.flatMap<{ id: string; name: string; ids: readonly string[] | null; muted?: boolean } & FolderPaint>((id) => {
    if (id === 'all') return [{ ...all, id, name: all?.name ?? 'Все', ids: null }];
    const section = folders.find((item) => item.id === id);
    if (!section) return [];
    return [section];
  });
  const index = Math.max(0, sections.findIndex(({ id }) => id === folder));

  const candidates = origin && !chats.some(({ id }) => id === origin.id) ? [...chats, origin] : chats;
  const rows = [
    { id: SELF_ID, name: 'Себе', note: 'Избранное', avatar: myAvatar },
    ...candidates
      .filter((c) => !c.favorites && !c.blocked && (!c.archived || c.id === chatId) && canWrite(getGroup(c.id)))
      .map((c) => ({ id: c.id, name: c.name, note: recipientStatus(c), avatar: c.avatar })),
  ];
  if (isWhiteBackground()) {
    const rank = (id: string) => id === SELF_ID ? -1 : recipientOrder.get(id) ?? Infinity;
    rows.sort((a, b) => rank(a.id) - rank(b.id));
  }
  if (chatId) rows.sort((a, b) => Number(b.id === chatId) - Number(a.id === chatId));
  const [query, setQuery] = useState('');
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
      if (deliver.current(id)) set(id, 'sent');
      else {
        set(id, 'idle');
        notify('Не удалось добавить в демочат. Проверьте доступ к истории и свободное место.');
      }
    }, SEND_MS);
  };
  const cancel = (id: string) => {
    window.clearTimeout(timers.current[id]);
    delete timers.current[id];
    set(id, 'idle');
  };
  const [notice, notify] = useToast();
  const resume = () => {
    setPaused(undefined);
    for (const id of paused?.ids ?? []) start(id);
  };
  const copy = () => {
    if (url) void copyText(url).then(ok => notify(ok
      ? delivery.shareVariant ? 'Ссылка на вариант скопирована' : 'Ссылка на материал скопирована'
      : 'Не удалось скопировать'));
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
      const open = () => {
        onClose();
        navigate(`/chat/${id}`);
      };
      return (
        <button type="button" className="send-row__button send-row__button--open" onClick={() => {
          if (!deferLeave(open)) open();
        }}>
          <span className="send-row__open-label">Открыть чат</span>
        </button>
      );
    }
    if (s === 'sending') {
      return (
        <button type="button" className="send-row__button send-row__button--sending" onClick={() => cancel(id)}>
          {!paused && <svg className="send-row__ring" aria-hidden="true">
            <rect pathLength="1" style={{ animationDuration: `${SEND_MS}ms` }} />
          </svg>}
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
  const pages = sections.map(({ id, ids }) => {
    const members = ids && new Set(ids);
    const shown = members ? found.filter((row) => members.has(row.id)) : found;
    return {
      key: id,
      node: (
        <>
          <ul className="send-list" data-list-size="medium" aria-label={`Кому отправить ${noun}`}>
            {shown.map((r) => {
              const sent = state[r.id] === 'sent';
              const content = (
                <>
                  <Avatar src={r.avatar} alt="" />
                  <span className="send-row__text">
                    <span className="send-row__name">{r.name}</span>
                    <span className={`send-row__note${sent ? ' send-row__note--sent' : ''}`}>{sent ? 'В демочате' : r.note}</span>
                  </span>
                </>
              );
              return <li key={r.id} className="send-row">{content}{action(r.id)}</li>;
            })}
          </ul>
          {shown.length === 0 && (q ? <ChatEmpty scene="search" title="Никого не нашли" /> : <p className="send-empty">В этом сборнике нет доступных чатов</p>)}
        </>
      ),
    };
  });

  const note = linkError ? 'Не удалось подготовить ссылку на вариант'
    : !fromLibrary && !delivery.shareVariant ? 'По ссылке материал откроется без настроек.' : '';
  const recipient = paused?.ids.length === 1 ? rows.find(row => row.id === paused.ids[0]) : undefined;
  return (
    <>
      <SheetOverlay title="Отправить" className="send-sheet send-sheet--delivery" onClose={() => {
        if (!deferLeave(dismiss)) dismiss();
      }}
        panelRef={sheet} withTabs
        dock={{ id: dockId, node: <SendDock id={dockId} delivery={delivery} deferLeave={deferLeave} copy={copy} share={share} notice={notice} /> }}>
        <RecipientPager label="Сборники чатов" placeholder={isWhiteBackground() ? 'Поиск диалогов' : 'Поиск чатов'} query={query} onQuery={setQuery}
          pages={pages} index={index} onIndexChange={tab => setFolder(sections[tab].id)}
          intro={<p className="send-tools__note" role="status">Демо · Собеседники ничего не получат.{note && ' ' + note}</p>}>
          {sections.map(({ id, name, color, ink }, tab) => (
            <Chip key={id} follow tone="chat" active={tab === index}
              paint={{ color, ink }} onClick={() => setFolder(id)}>{name}</Chip>
          ))}
        </RecipientPager>
      </SheetOverlay>
      {paused && (
        <ConfirmSheet title="Отменить отправку?" danger
          text={recipient
            ? `Отправка в «${recipient.id === SELF_ID ? 'Избранное' : recipient.name}» приостановлена.`
            : `Отправка приостановлена. Выбрано чатов — ${paused.ids.length}.`}
          confirm="Отменить" cancel="Продолжить" onConfirm={paused.leave} onClose={resume} />
      )}
    </>
  );
}

/** Панель вне движущегося листа. При перетаскивании окна вкладки остаются на месте. */
function SendDock({ id, delivery, deferLeave, copy, share, notice }: {
  deferLeave: (leave: () => void) => boolean;
  id: string;
  delivery: DeliveryProps; copy: () => void; share: () => void; notice: string | null;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const { onPass, onClose } = delivery;
  useTabAction(onPass ? {
    icon: 'play', label: delivery.passLabel ?? 'Пройти', host, disabled: false,
    deferLeave,
    onClick: () => {
      if (deferLeave(onPass)) return;
      // Закрытие и открытие инструкции идут одним переходом, без промежуточного самолётика.
      host?.parentElement?.setAttribute('data-no-exit', '');
      onPass();
    },
    onLeave: onClose,
  } : { icon: 'close', label: 'Закрыть', host, disabled: false, deferLeave,
    onClick: () => { if (!deferLeave(onClose)) onClose(); }, onLeave: onClose });

  return (
    <div id={id} ref={setHost} className="send-sheet__dock action-dock" data-no-swipe="">
      {onPass && <div className="settings-actions">
        <button type="button" aria-label={delivery.shareVariant ? 'Скопировать ссылку на вариант' : 'Скопировать ссылку на материал без настроек'} disabled={!delivery.url} onClick={copy}>
          <Link aria-hidden="true" />Ссылка
        </button>
        <button type="button" disabled={!delivery.url} onClick={share}>
          <IconShareLine aria-hidden="true" />Поделиться
        </button>
      </div>}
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
