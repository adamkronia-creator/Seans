import IconUp from '../../assets/icons/solar/alt-arrow-up.svg?react';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import IconRead from '../../assets/icons/solar/chat-round-dots.svg?react';
import { createPortal } from 'react-dom';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { IconArchiveMk, IconBellMk } from '../../components/ChatItem/ChatIcons';
import { Badge } from '../../components/Badge/Badge';
import { IconTrash } from '../../components/ChatParts/ChatIcons';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { IconBellOff, IconFolderPlus, IconPinned } from '../../components/FolderMenu/FolderIcons';
import { RemoveSheet } from '../../components/Profile/ProfileSheets';
import { guardBack } from '../../router';
import { movePinned, markRead, markUnread, clearHistory, deleteChats, setArchivedMany, setBlockedMany, setMutedMany, setPinnedMany } from '../../data/chatStore';
import type { Chat } from '../../data/chats';
import { setFolderItems, useFolders } from '../../data/folders';
import { plural } from '../../data/taskValues';

const CHATS: [string, string, string] = ['чат', 'чата', 'чатов'];
const count = (n: number) => `${n} ${plural(n, CHATS)}`;

/** Три точки по вертикали: «ещё» */
const IconMore = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5.5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="18.5" r="1.8" />
  </svg>
);
/** Очистить историю: метла */
const IconBroom = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 4l-7.5 8M10.5 11.5l2 2M4 20c3.5 0 6-1.5 7-5l-2.5-2.5C6 14.5 5 17 4 20z" />
  </svg>
);
const IconBlock = () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6 6l12 12" />
  </svg>
);

/**
 * Выбор чатов в списке (как в Telegram): долгое нажатие на строку включает выбор, дальше строки выбираются нажатием. В шапке вместо
 * заголовка крестик, число выбранных и кнопки — уведомления, архив, удалить, «ещё» (закрепить, в сборник, очистить историю, заблокировать).
 * После любого действия выбор снимается. «Избранное» не выбирается: у него нет ни архива, ни удаления.
 */
export function useChatSelection(say: (text: string) => void, onArchive: (ids: string[]) => void) {
  const [ids, setIds] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ kind: 'more' | 'folder'; rect: DOMRect; opener: HTMLElement } | null>(null);
  const [ask, setAsk] = useState<'delete' | 'clear' | null>(null);
  const folders = useFolders('chats');
  const selecting = ids.length > 0;

  const toggle = useCallback((chat: Chat) => {
    if (chat.favorites) return;
    setIds((prev) => (prev.includes(chat.id) ? prev.filter((id) => id !== chat.id) : [...prev, chat.id]));
  }, []);
  const clear = useCallback(() => setIds([]), []);

  /** Системная «назад» снимает выбор, а не уводит со страницы */
  useEffect(() => {
    if (!selecting) return;
    return guardBack(clear);
  }, [selecting, clear]);

  useEffect(() => {
    if (!selecting) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !menu && !ask && clear();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [selecting, menu, ask, clear]);

  /** Нужны сами чаты, чтобы знать, закреплены ли они и без звука ли: список приходит из страницы при каждом показе шапки */
  const header = (all: Chat[], screen: HTMLElement | null): ReactNode => {
    if (!selecting) return undefined;
    const picked = all.filter((c) => ids.includes(c.id));
    const n = ids.length;
    const allMuted = picked.length > 0 && picked.every((c) => c.muted);
    const allPinned = picked.length > 0 && picked.every((c) => c.pinned);
    // Среди выбранных есть группа или канал: заблокировать их нельзя (из них выходят), а удаление — это выход
    const hasGroups = picked.some((c) => c.kind);
    const done = (text: string) => {
      say(text);
      clear();
    };
    const more = (kind: 'more' | 'folder', el: HTMLElement) => setMenu({ kind, rect: el.getBoundingClientRect(), opener: el });
    const hasUnread = picked.some(c => c.unread > 0);
    const allBlocked = picked.every(c => c.blocked);
    const pinned = all.filter(c => c.pinned && !c.archived && !c.favorites);
    const place = n === 1 ? pinned.findIndex(c => c.id === ids[0]) : -1;
    const moreItems: ChipMenuItem[] = [
      { key: 'read', label: hasUnread ? 'Прочитать' : 'Отметить непрочитанным', Icon: IconRead,
        run: () => {
          if (hasUnread) ids.forEach(markRead);
          else markUnread(ids);
          clear();
        } },
      {
        key: 'pin',
        label: allPinned ? 'Открепить' : 'Закрепить',
        Icon: IconPinned,
        run: () => {
          setPinnedMany(ids, !allPinned);
          done(allPinned ? `Откреплено: ${count(n)}` : `Закреплено: ${count(n)}`);
        },
      },
      ...(place > 0 ? [{ key: 'up', label: 'Переместить выше', Icon: IconUp, run: () => movePinned(ids[0], -1) }] : []),
      ...(place >= 0 && place < pinned.length - 1 ? [{ key: 'down', label: 'Переместить ниже', Icon: IconDown, run: () => movePinned(ids[0], 1) }] : []),
      { key: 'folder', label: 'Добавить в сборник', Icon: IconFolderPlus, run: () => more('folder', menu?.opener ?? document.body) },
      { key: 'clear', label: 'Очистить историю', Icon: IconBroom, run: () => setAsk('clear') },
      ...(hasGroups
        ? []
        : [
            {
              key: 'block',
              label: allBlocked ? 'Разблокировать' : 'Заблокировать',
              Icon: IconBlock,
              danger: true,
              run: () => {
                setBlockedMany(ids, !allBlocked);
                done(allBlocked ? 'Блокировка снята' : n === 1 ? `«${picked[0]?.name ?? 'Чат'}» заблокирован` : `Заблокировано: ${count(n)}`);
              },
            },
          ]),
    ];
    const folderItems: ChipMenuItem[] = folders.map((f) => ({
      key: `folder-${f.id}`,
      label: f.name,
      Icon: IconFolderPlus,
      run: () => {
        setFolderItems('chats', f.id, [...new Set([...f.ids, ...ids])]);
        done(`Добавлено в сборник «${f.name}»: ${count(n)}`);
      },
    }));
    return (
      <>
        <button type="button" className="chats-header__action" aria-label="Отменить выбор" onClick={clear}>
          <IconBack />
        </button>
        <span className="chats-header__count" aria-live="polite" aria-label={`Выбрано: ${n}`}>
          <span className="library-selection__title">Выбрано<Badge count={n} /></span>
        </span>
        <button
          type="button"
          className="chats-header__action"
          aria-label={allMuted ? 'Включить уведомления' : 'Отключить уведомления'}
          onClick={() => {
            setMutedMany(ids, !allMuted);
            done(allMuted ? `Уведомления включены: ${count(n)}` : `Уведомления выключены: ${count(n)}`);
          }}
        >
          {allMuted ? <IconBellMk /> : <IconBellOff />}
        </button>
        <button
          type="button"
          className="chats-header__action"
          aria-label="В архив"
          onClick={() => {
            onArchive(ids);
            setArchivedMany(ids, true);
            done(n === 1 ? `«${picked[0]?.name ?? 'Чат'}» перенесён в архив` : `В архив перенесено: ${count(n)}`);
          }}
        >
          <IconArchiveMk />
        </button>
        <button type="button" className="chats-header__action" aria-label="Удалить" onClick={() => setAsk('delete')}>
          <IconTrash />
        </button>
        <button type="button" className="chats-header__action" aria-label="Ещё" aria-haspopup="menu" onClick={(e) => more('more', e.currentTarget)}>
          <IconMore />
        </button>
        {menu && screen && createPortal(<ChipMenu label={menu.kind === 'more' ? 'Действия с чатами' : 'Выберите сборник'} width={Math.min(280, window.innerWidth - 32)} anchor={menu.rect} opener={menu.opener} items={menu.kind === 'more' ? moreItems : folderItems.length ? folderItems : [{ key: 'none', label: 'Сборников пока нет', Icon: IconFolderPlus, run: () => say('Чтобы создать сборник, удерживайте «Все»') }]} onClose={() => setMenu(null)} />, screen)}
        {ask === 'delete' && (
          <RemoveSheet
            title={`Удалить ${count(n)}?`}
            text={hasGroups ? 'Переписка будет удалена без возможности восстановления. Из общих чатов и каналов вы выйдете, а созданные вами будут удалены у всех пользователей.' : 'Чаты вместе с перепиской будут удалены без возможности восстановления.'}
            confirm="Удалить"
            onClose={() => setAsk(null)}
            onConfirm={() => {
              deleteChats(ids);
              setAsk(null);
              done(`Удалено: ${count(n)}`);
            }}
          />
        )}
        {ask === 'clear' && (
          <RemoveSheet
            title="Очистить историю?"
            text="Переписка будет удалена, а сами чаты останутся в списке."
            confirm="Очистить"
            onClose={() => setAsk(null)}
            onConfirm={() => {
              clearHistory(ids);
              setAsk(null);
              done(`История очищена: ${count(n)}`);
            }}
          />
        )}
      </>
    );
  };

  return { ids, selecting, toggle, clear, header };
}
