import IconHistory from '../../assets/icons/solar/history.svg?react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconPenNew } from '../../components/GroupUi/GroupIcons';
import { type SectionId, type CaseKind } from '../../data/chatTabs';
import { SECTION_ICON, SECTION_LABEL } from './chatSections';
import { IconChevronDown, IconCopy, IconForward, IconReply, IconTrash } from '../../components/ChatParts/ChatIcons';
import { EMOJI_GROUPS } from '../../data/emojiSet';
import type { Message } from '../../data/messages';
import { IconPinned } from '../../components/FolderMenu/FolderIcons';
import { reducedMotion } from '../../utils/swipe';

/** Быстрые реакции над меню сообщения; остальные — по стрелке «ещё» */
const QUICK_REACTIONS = ['❤️', '👍', '👎', '🔥', '🥰', '👏', '😁'];
const MORE_REACTIONS = [
  ...(EMOJI_GROUPS.find(g => g.id === 'smileys')?.emojis ?? []),
  ...(EMOJI_GROUPS.find(g => g.id === 'people')?.emojis ?? []).slice(0, 40),
];
const REACT_BAR_H = 48;
const REACT_GRID_H = 240;
const REACT_BAR_W = 328;
const MENU_W = 200;
const MENU_ITEM_H = 48;
const MENU_GAP_H = 16;
/** Не ближе к краю ленты, чем поле страницы (--page-gutter), как у меню чипса */
const MENU_EDGE = 16;

/** Что в меню сообщения разрешено: в обычном чате всё (правка — только у своего текста, её определяет permsFor), в группе и канале — по правам и настройкам */
export interface MenuPerms {
  reply: boolean;
  edit: boolean;
  pin: boolean;
  forward: boolean;
  copy: boolean;
  remove: boolean;
  /** Реакции, которые можно поставить; null — любые (обычный чат); пустой список — реакции выключены */
  reactions: string[] | null;
}

export const FULL_PERMS: MenuPerms = { reply: true, edit: false, pin: true, forward: true, copy: true, remove: true, reactions: null };

/** В меню есть что показать: реакции или хотя бы одно действие */
export const hasMenu = (p: MenuPerms) => p.reactions === null || p.reactions.length > 0 || p.reply || p.edit || p.pin || p.forward || p.copy || p.remove;

/** Меню сообщения по долгому нажатию: реакции, ответить, изменить, закрепить, переслать, копировать, удалить */
export function MessageMenu({
  message,
  rect,
  bounds,
  perms,
  mine,
  onClose,
  onReply,
  onEdit,
  onHistory,
  targets,
  onSaveText,
  onPin,
  onDelete,
  onReact,
  onForward,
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
  targets: { id: SectionId; kind: CaseKind; label: string }[];
  onSaveText?: (target: CaseKind, id: SectionId) => void;
  onPin: () => void;
  onDelete: () => void;
  onReact: (emoji: string) => void;
  onForward: () => void;
  /** Нажали на неудачу в строке состояния: открыть окно с причиной */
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
  const groups = [
    [
      ...(perms.reply ? [{ label: 'Ответить', Icon: IconReply, run: onReply, danger: false }] : []),
      ...(perms.forward ? [{ label: 'Переслать', Icon: IconForward, run: onForward, danger: false }] : []),
      ...(perms.copy && message.text ? [{ label: 'Копировать', Icon: IconCopy, run: onCopy, danger: false }] : []),
    ],
    [
      ...(onHistory ? [{ label: 'История правок', Icon: IconHistory, run: onHistory, danger: false }] : []),
      ...(onSaveText ? targets.map(({ id, kind, label }) => ({
        label: label === SECTION_LABEL[kind] ? (kind === 'notes' ? 'В заметки' : 'В сведения') : 'В «' + label + '»',
        Icon: SECTION_ICON[kind], run: () => onSaveText(kind, id), danger: false,
      })) : []),
      ...(perms.edit ? [{ label: 'Изменить', Icon: IconPenNew, run: onEdit, danger: false }] : []),
      ...(perms.pin ? [{ label: message.pinned ? 'Открепить' : 'Закрепить', Icon: IconPinned, run: onPin, danger: false }] : []),
    ],
    [...(perms.remove ? [{ label: 'Удалить', Icon: IconTrash, run: onDelete, danger: true }] : [])],
  ].filter((g) => g.length > 0);
  const items = groups.flat();
  // Панель реакций: в группе и канале только те, что разрешил владелец, и без стрелки «ещё»; если реакции выключены, панели нет
  const quick = perms.reactions ?? QUICK_REACTIONS;
  const reactable = quick.length > 0;
  const expandable = perms.reactions === null;
  const barH = reactable ? REACT_BAR_H + 8 : 0;
  const hasList = items.length > 0;
  const h = items.length * MENU_ITEM_H + Math.max(0, groups.length - 1) * MENU_GAP_H + (hasList ? 8 : 0);
  const minLeft = (bounds?.left ?? 0) + MENU_EDGE;
  const right = (bounds?.right ?? window.innerWidth) - MENU_EDGE;
  const maxLeft = right - MENU_W;
  const left = Math.max(minLeft, Math.min(mine ? rect.right - MENU_W : rect.left, maxLeft));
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
        <ul className="msg-menu" role="menu" style={{ left, top, width: MENU_W, maxHeight: bottomLimit - top, transformOrigin: origin }} onClick={(e) => e.stopPropagation()}>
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
                    <span className="msg-menu__label">{label}</span>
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
