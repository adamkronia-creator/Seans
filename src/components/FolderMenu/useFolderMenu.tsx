import { flushSync } from 'react-dom';
import { reducedMotion } from '../../utils/swipe';
import { useTabAction } from '../TabBar/useTabAction';
import Left from '../../assets/icons/solar/alt-arrow-left.svg?react';
import Right from '../../assets/icons/solar/alt-arrow-right.svg?react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { onRemoveFolderAsk, startFolderEdit, stopFolderEdit, useFolderEditing } from '../../data/folderEdit';
import { moveFolderSection, getFolderSections, getFolders } from '../../data/folders';
import { createFolder, deleteFolder, toggleFolderMuted, useFolders, type Folder, type FolderScope } from '../../data/folders';
import { navigate } from '../../router';
import { IconTrash } from '../ChatParts/ChatIcons';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { IconPlusLine } from '../Profile/ProfileIcons';
import { FolderRemoval } from './FolderRemoval';
import { Toast } from '../Toast/Toast';
import { useToast } from '../Toast/useToast';
import { ChipMenu, type ChipMenuItem } from './ChipMenu';
import { IconBellOff, IconBellOn, IconReorder } from './FolderIcons';
import { useFolderDrag } from './useFolderDrag';

function ReorderDone() {
  useTabAction({ icon: 'done', label: 'Готово', disabled: false, onClick: stopFolderEdit, onLeave: stopFolderEdit });
  return null;
}

/** Адрес экрана настроек папки: раздел определяется вкладкой, на которой он открыт */
export const folderPath = (id: string) => `/folder/${id}`;

type Sheet = { kind: 'remove'; folder: Folder };

/**
 * Всё, что происходит по долгому нажатию на чипс раздела: меню, окно порядка, вопрос перед удалением и подсказки.
 * Страница вешает `open` на `onLongPress` чипсов и кладёт `node` внутрь себя (подсказка встаёт у низа страницы).
 *
 * Меню папки: изменить порядок, настроить папку, уведомления (только у чатов), удалить. Меню у «Все»: создать папку и порядок —
 * так создаётся новая папка, отдельной кнопки «+» в ряду чипсов нет.
 */
export function useFolderMenu(scope: FolderScope): { open: (id: string, chip: HTMLElement) => void; node: ReactNode } {
  const folders = useFolders(scope);
  const [menu, setMenu] = useState<{ id: string; rect: DOMRect; chip: HTMLElement } | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, say] = useToast();

  const open = useCallback((id: string, chip: HTMLElement) => setMenu({ id, rect: chip.getBoundingClientRect(), chip }), []);
  const close = useCallback(() => setMenu(null), []);
  const editing = useFolderEditing(scope);
  useFolderDrag(scope, editing, moveFolderSection, getFolderSections);
  // Значок удаления на чипсе и Escape
  useEffect(() => {
    const off = onRemoveFolderAsk((s, id) => {
      const target = getFolders(s).find((f) => f.id === id);
      if (s === scope && target) setSheet({ kind: 'remove', folder: target });
    });
    return off;
  }, [scope]);
  useEffect(() => {
    if (!editing || sheet) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && stopFolderEdit();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [editing, sheet]);

  const folder = menu ? folders.find((f) => f.id === menu.id) : undefined;
  const order = getFolderSections(scope);
  const shift = (id: string, direction: -1 | 1) => {
    const row = menu?.chip.parentElement;
    if (scope !== 'tasks' || !menu || !row || reducedMotion()) return moveFolderSection(scope, id, direction);
    // Плашка выбранного сборника — отдельный сосед кнопок. Перемещаем её тем же ходом.
    const elements = Array.from(row.querySelectorAll<HTMLElement>(':scope > :is(.chip, .chips-pill)'));
    const before = elements.map(el => ({ x: el.getBoundingClientRect().left, offset: el.offsetLeft }));
    flushSync(() => moveFolderSection(scope, id, direction));
    const moves = elements.map((el, i) => ({
      el, delta: before[i].x - el.getBoundingClientRect().left, swapped: before[i].offset !== el.offsetLeft,
    }));
    // Ряд может заодно прокрутиться. Притушим только одну из двух пересекающихся кнопок.
    const top = moves.find(m => m.swapped && m.el.matches('.chip--active'))?.el ?? menu.chip;
    for (const { el, delta, swapped } of moves) {
      if (Math.abs(delta) < 1) continue;
      const under = swapped && el !== top && el.matches('.chip');
      el.animate([
        { translate: `${delta}px` },
        ...(under ? [{ opacity: 0.15, offset: 0.5 }] : []),
        { translate: '0px' },
      ], { duration: 300, easing: 'cubic-bezier(.3,0,.2,1)' });
    }
  };
  const reorder: ChipMenuItem[] = [];
  if (menu && order.length > 1) {
    const at = order.indexOf(menu.id);
    if (at > 0) reorder.push({ key: 'left', label: 'Сдвинуть влево', Icon: Left, run: () => shift(menu.id, -1) });
    if (at >= 0 && at < order.length - 1) reorder.push({ key: 'right', label: 'Сдвинуть вправо', Icon: Right, run: () => shift(menu.id, 1) });
    reorder.push({ key: 'order', label: 'Изменить порядок', Icon: IconReorder, run: () => startFolderEdit(scope) });
  }

  let items: ChipMenuItem[] = [];
  if (reorder.length) reorder[0].gap = true;
  if (menu && !folder) {
    const id = menu.id;
    items = [
      { key: 'edit', label: scope === 'tasks' ? 'Настроить сборник' : 'Настроить папку', Icon: Settings, run: () => navigate(folderPath(id)) },
      ...(id === 'all' ? [
        { key: 'manage', label: scope === 'tasks' ? 'Настроить сборники' : 'Настроить папки', Icon: Settings, run: () => navigate('/folders') },
        { key: 'create', label: scope === 'tasks' ? 'Создать сборник' : 'Создать папку', Icon: IconPlusLine, run: () => navigate(folderPath(createFolder(scope))) },
      ] : []),
      ...reorder,
    ];
  } else if (folder) {
    items = [
      { key: 'edit', label: scope === 'tasks' ? 'Настроить сборник' : 'Настроить папку', Icon: Settings, run: () => navigate(folderPath(folder.id)) },
      ...(scope === 'chats'
        ? [
            {
              key: 'mute',
              label: folder.muted ? 'Вкл. уведомления' : 'Откл. уведомления',
              Icon: folder.muted ? IconBellOn : IconBellOff,
              run: () => say(toggleFolderMuted(scope, folder.id) ? `Уведомления папки «${folder.name}» выключены` : `Уведомления папки «${folder.name}» включены`),
            },
          ]
        : []),
      ...reorder,
      { key: 'delete', gap: true, label: 'Удалить', Icon: IconTrash, danger: true, run: () => setSheet({ kind: 'remove', folder }) },
    ];

  }

  const node = (
    <>
      {menu && items.length > 0 && <ChipMenu anchor={menu.rect} opener={menu.chip} items={items} onClose={close} />}
      {editing && !(scope === 'tasks' && sheet) && <ReorderDone />}
      {sheet?.kind === 'remove' && (
        <FolderRemoval
          scope={scope}
          name={sheet.folder.name}
          onConfirm={() => {
            deleteFolder(scope, sheet.folder.id);
            say(scope === 'tasks' ? `Сборник «${sheet.folder.name}» удалён` : `Папка «${sheet.folder.name}» удалена`);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {toast && <Toast text={toast} />}
    </>
  );

  return { open, node };
}
