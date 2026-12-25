import { isWhiteBackground } from '../../utils/appearance';
import { useExitAnimation } from '../../utils/exitAnimation';
import { useTabAction } from '../../components/TabBar/useTabAction';
import { SendSheet } from '../../components/TestSettings/SendSheet';
import Close from '../../assets/icons/solar/close.svg?react';
import { sendLibraryItem } from '../../data/sendMaterials';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { TaskHeart } from '../../components/LibraryCard/FavoriteButton';
import IconPin from '../../assets/icons/solar/pin.svg?react';
import IconAddFolder from '../../assets/icons/solar/add-folder.svg?react';
import { Badge } from '../../components/Badge/Badge';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { IconFolderPlus } from '../../components/FolderMenu/FolderIcons';
import { setFolderItems, useFolders, type FolderScope } from '../../data/folders';
import type { LibraryItem } from '../../data/library';
import { plural } from '../../data/taskValues';
import { guardBack } from '../../router';

interface Options {
  kind: 'test' | 'task';
  scope: FolderScope;
  /** Все материалы раздела по id: из них берутся выбранные */
  byId: ReadonlyMap<string, LibraryItem>;
  favorites: ReadonlySet<string>;
  pinned: ReadonlySet<string>;
  onSetFavorites: (ids: string[], on: boolean) => void;
  onSetPinned: (ids: string[], on: boolean) => void;
  /** Подсказка внизу экрана */
  say: (text: string) => void;
  /** Можно ли отправить материал: у части заданий настроек пока нет */
  canSend: (item: LibraryItem) => boolean;
}

function SendBar({ open, clear }: { open: () => void; clear: () => void }) {
  const dock = useRef<HTMLDivElement>(null);
  useExitAnimation(dock, 'parent');
  useTabAction({ icon: 'send', label: 'Отправить', disabled: false, onClick: open, onLeave: clear });
  return (
    <div ref={dock} className="library-send settings-actions" data-no-exit={isWhiteBackground() ? undefined : ''}>
      <button type="button" onClick={clear}><Close aria-hidden="true" />Отмена</button>
    </div>
  );
}

export function useLibrarySelection(o: Options) {
  const [ids, setIds] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ rect: DOMRect; opener: HTMLElement } | null>(null);
  const [sending, setSending] = useState(false);
  const sent = useRef(false);
  const folders = useFolders(o.scope);
  const selecting = ids.length > 0;
  const noun: [string, string, string] = o.kind === 'test' ? ['тест', 'теста', 'тестов'] : ['задание', 'задания', 'заданий'];
  const count = (n: number) => `${n} ${plural(n, noun)}`;

  const toggle = useCallback((item: LibraryItem) => setIds((prev) => (prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id])), []);
  const clear = useCallback(() => {
    setSending(false);
    setIds([]);
  }, []);

  /** Долгое нажатие: выбирает строку. Список тут же сдвигается (истории сворачиваются), и отпускание пальца может попасть в соседнюю строку, поэтому
      клик сразу после него (пока палец на экране и ещё 400 мс после) не считается нажатием */
  const heldAt = useRef(0);
  const hold = useCallback(
    (item: LibraryItem) => {
      heldAt.current = Infinity;
      const release = () => {
        heldAt.current = Date.now();
        window.removeEventListener('pointerup', release, true);
        window.removeEventListener('pointercancel', release, true);
      };
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', release, true);
      toggle(item);
    },
    [toggle],
  );
  const justHeld = useCallback(() => Date.now() - heldAt.current < 400, []);

  // Системная «назад» снимает выбор, а не уводит со страницы
  useEffect(() => {
    if (!selecting) return;
    return guardBack(clear);
  }, [selecting, clear]);

  useEffect(() => {
    if (!selecting) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !menu && !sending && clear();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [selecting, menu, sending, clear]);

  // Выбранный материал мог исчезнуть из каталога: берём только те, что есть
  const picked = ids.map((id) => o.byId.get(id)).filter((x): x is LibraryItem => Boolean(x));
  const n = picked.length;
  const done = (text: string) => {
    o.say(text);
    clear();
  };

  const header = (): ReactNode => {
    if (!selecting) return undefined;
    const allFav = picked.every((p) => o.favorites.has(p.id));
    const allPinned = picked.every((p) => o.pinned.has(p.id));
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
          className="chats-header__action task-heart-action"
          aria-label={allFav ? 'Убрать из избранного' : 'Добавить в избранное'}
          onClick={() => {
            o.onSetFavorites(ids, !allFav);
            o.say(allFav ? `Убрано из избранного: ${count(n)}` : `Добавлено в избранное: ${count(n)}`);
          }}
        >
          <TaskHeart favorite={allFav} />
        </button>
        <button
          type="button"
          className="chats-header__action"
          aria-label={allPinned ? 'Открепить' : 'Закрепить'}
          onClick={() => {
            o.onSetPinned(ids, !allPinned);
            o.say(allPinned ? `Откреплено: ${count(n)}` : `Закреплено: ${count(n)}`);
          }}
        >
          {allPinned ? <span className="task-pin" aria-hidden="true" /> : <IconPin />}
        </button>
        <button
          type="button"
          className="chats-header__action"
          aria-label={o.scope === 'tasks' ? 'Добавить в сборник' : 'Добавить в папку'}
          aria-haspopup="menu"
          onClick={(e) => setMenu({ rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget })}
        >
          <IconAddFolder />
        </button>
      </>
    );
  };

  const send = (): ReactNode => {
    if (!selecting) return null;
    const folderItems: ChipMenuItem[] = folders.map((f) => ({
      key: f.id,
      label: f.name,
      Icon: IconFolderPlus,
      run: () => {
        setFolderItems(o.scope, f.id, [...new Set([...f.ids, ...ids])]);
        done(`Добавлено в ${o.scope === 'tasks' ? 'сборник' : 'папку'} «${f.name}»: ${count(n)}`);
      },
    }));
    const sendable = picked.filter(o.canSend);
    const open = () => {
      if (!sendable.length) return o.say(o.kind === 'task' ? 'У выбранных заданий пока нет настроек для отправки' : 'Выбранное нельзя отправить');
      sent.current = false;
      setSending(true);
    };
    return (
      <>
        {menu && (
          <ChipMenu
            anchor={menu.rect}
            opener={menu.opener}
            items={folderItems.length ? folderItems : [{ key: 'none', label: o.scope === 'tasks' ? 'Сборников пока нет' : 'Папок пока нет', Icon: IconFolderPlus, run: () => o.say(o.scope === 'tasks' ? 'Чтобы создать сборник, удерживайте «Все»' : 'Создайте папку: удерживайте чипс «Все»') }]}
            onClose={() => setMenu(null)}
          />
        )}
        {!sending && <SendBar open={open} clear={clear} />}
        {sending && (
          <SendSheet fromLibrary noun={o.kind === 'test' ? 'тесты' : 'задания'}
            onDeliver={(chatId) => {
              sendable.forEach((item) => sendLibraryItem(chatId, o.kind, item));
              sent.current = true;
            }}
            onClose={() => {
              if (!sent.current) return setSending(false);
              clear();
              if (n > sendable.length) o.say(`Без настроек пропущено: ${n - sendable.length}`);
            }} />
        )}
      </>
    );
  };

  return { ids, selecting, toggle, hold, justHeld, clear, header, send };
}
