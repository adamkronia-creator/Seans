import { CollectionHeader, CollectionIntro, CollectionPanel, FolderDone } from '../FolderPage/CollectionLayout';
import ArrowLeft from '../../assets/icons/solar/arrow-left.svg?react';
import { flushSync } from 'react-dom';
import { useRef, useState } from 'react';
import { ChipMenu, type ChipMenuItem } from '../../components/FolderMenu/ChipMenu';
import { folderPath } from '../../components/FolderMenu/useFolderMenu';
import { FOLDER_NOUNS } from '../../components/FolderMenu/folderTexts';
import { IconTrash } from '../../components/ChatParts/ChatIcons';
import { Collapse } from '../../components/Collapse/Collapse';
import { IconBack } from '../../components/icons';
import Settings from '../../assets/icons/solar/settings.svg?react';
import { IconPlusLine } from '../../components/Profile/ProfileIcons';
import { FolderRemoval } from '../../components/FolderMenu/FolderRemoval';
import { useChats } from '../../data/chatStore';
import {
  addFolderWith, createFolder, deleteFolder, getFolder, moveFolderSection, TASK_RECOMMENDED,
  useFolderSections, useFolders, type Folder, type FolderScope,
} from '../../data/folders';
import { plural } from '../../data/taskValues';
import { goBack, navigate } from '../../router';
import { reducedMotion } from '../../utils/swipe';
import { flip } from '../../utils/flip';
import { useListMotion } from '../../utils/listMotion';
import { useSwipeBack } from '../../utils/swipeBack';
import '../FolderPage/FolderPage.css';
import './FoldersPage.css';

export const foldersPath = '/folders';

const TEXTS: Record<FolderScope, { title: string; all: string; lead: string }> = {
  chats: { title: 'Папки с чатами', all: 'Все чаты', lead: 'Вы можете создать папки с нужными чатами и переключаться между ними.' },
  tests: { title: 'Папки с тестами', all: 'Все тесты', lead: 'Вы можете создавать папки с выбранными тестами для комфортного поиска и навигации в библиотеке' },
  tasks: { title: 'Порядок сборника', all: 'Все задания', lead: 'Создавайте папки с материалами, чтобы сделать поиск и навигацию в библиотеке комфортнее' },
};

function ListPanel({ collection, title, children }: { collection: boolean; title: string; children: React.ReactNode }) {
  if (collection) return <CollectionPanel title={title}>{children}</CollectionPanel>;
  return (
    <section className="fp__card" aria-label={title}>
      <h2 className="fp__heading fp__heading--pad">{title}</h2>
      {children}
    </section>
  );
}

/** Рекомендованные папки чатов, как в Telegram: название, пояснение и состав на момент добавления */
const RECOMMENDED: { name: string; note: string; pick: (c: { unread: number; pinned?: boolean }) => boolean }[] = [
  { name: 'Новые', note: 'Чаты с новыми сообщениями', pick: (c) => c.unread > 0 },
  { name: 'Закреплённые', note: 'Чаты, которые вы закрепили', pick: (c) => c.pinned === true },
];

/**
 * «Папки с чатами» (как в Telegram, открывается из меню чипса «Все»): все папки списком. Строку можно перетащить за значок слева,
 * у каждой папки меню «Настроить» и «Удалить», внизу «Создать». Системные разделы перемещаются вместе с пользовательскими.
 */
export function FoldersPage({ scope }: { scope: FolderScope }) {
  const folders = useFolders(scope);
  const sections = useFolderSections(scope);
  const chats = useChats();
  const text = TEXTS[scope];
  // Рекомендуются только те, которых в ряду ещё нет (по названию)
  const taken = new Set(folders.map((f) => f.name.trim().toLowerCase()));
  const collection = scope === 'tasks';
  const suggestions = collection ? TASK_RECOMMENDED : scope === 'chats' ? RECOMMENDED : [];
  const recommended = suggestions.filter((r) => !taken.has(r.name.toLowerCase()));
  const [menu, setMenu] = useState<{ folder: Folder; rect: DOMRect; opener: HTMLElement } | null>(null);
  const [asking, setAsking] = useState<Folder | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const recList = useRef<HTMLUListElement>(null);
  // Папку добавили или удалили: строки переезжают, новая проявляется, удалённая схлопывается; рекомендация, которую приняли, тоже уходит плавно.
  // Пока строку тащат за значок, список двигает сама перестановка (data-motion-off)
  useListMotion(list, { attr: 'data-id', leave: true, expand: collection });
  useListMotion(recList, { leave: true, enter: collection, expand: collection });
  useSwipeBack('.fs', asking === null, () => goBack('/'));

  // Перетаскивание за значок: строка идёт за пальцем, при пересечении середины соседа порядок меняется (как у чипсов)
  const grab = (e: React.PointerEvent<HTMLElement>, id: string) => {
    const handle = e.currentTarget;
    const row = handle.closest('li') as HTMLElement | null;
    if (!row) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const top0 = row.offsetTop;
    row.classList.add('fs-row--dragging');
    list.current?.setAttribute('data-motion-off', '');
    row.style.transition = reducedMotion() ? 'none' : 'box-shadow 0.16s';
    const place = (y: number) => {
      row.style.transform = `translateY(${top0 + (y - y0) - row.offsetTop}px)`;
    };
    const moveEv = (ev: PointerEvent) => {
      place(ev.clientY);
      const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('li[data-id]') ?? []);
      const at = rows.indexOf(row);
      const c = top0 + ev.clientY - y0 + row.offsetHeight / 2;
      const n = rows[at + 1];
      const p = rows[at - 1];
      const direction = n && c > n.offsetTop + n.offsetHeight / 2 ? 1
        : p && c < p.offsetTop + p.offsetHeight / 2 ? -1 : 0;
      if (!direction) return;
      const before = new Map(rows.map((el) => [el, el.offsetTop]));
      // Переставляем до следующего кадра. При переносе узла браузер может снять захват указателя.
      flushSync(() => moveFolderSection(scope, id, direction));
      if (!handle.hasPointerCapture(ev.pointerId)) handle.setPointerCapture(ev.pointerId);
      place(ev.clientY);
      flip(rows.filter(el => el !== row), before, 'y');
    };
    const done = () => {
      handle.removeEventListener('pointermove', moveEv);
      handle.removeEventListener('pointerup', done);
      handle.removeEventListener('pointercancel', done);
      row.classList.remove('fs-row--dragging');
      list.current?.removeAttribute('data-motion-off');
      row.style.transition = reducedMotion() ? 'none' : 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.2s';
      row.style.transform = '';
      window.setTimeout(() => (row.style.transition = ''), 240);
    };
    handle.addEventListener('pointermove', moveEv);
    handle.addEventListener('pointerup', done);
    handle.addEventListener('pointercancel', done);
  };

  const items: ChipMenuItem[] = menu
    ? [
        { key: 'edit', label: collection ? 'Настроить сборник' : 'Настроить папку', Icon: Settings, run: () => navigate(folderPath(menu.folder.id)) },
        { key: 'delete', gap: true, label: 'Удалить', Icon: IconTrash, danger: true, run: () => setAsking(menu.folder) },
      ]
    : [];

  return (
    <section data-task-folders={scope === 'tests' || undefined} className={`fp fs${collection ? ' collection-page test-document task-document' : ''}`}>
      {collection && !asking && <FolderDone />}
      {collection ? <CollectionHeader multiple /> : (
        <header className="fp__header">
          <button type="button" className="fp__back" aria-label="Назад" onClick={() => goBack('/')}>
            {scope !== 'chats' ? <ArrowLeft /> : <IconBack />}
          </button>
          <div className="fp__who">
            <h1 className="fp__title">{text.title}</h1>
            <p className="fp__subtitle">{scope === 'tests' ? 'Диагностика' : 'Настройка папок'}</p>
          </div>
        </header>
      )}
      <div className="fp__scroll">
        {collection ? <CollectionIntro><p>{text.lead}</p></CollectionIntro> : (
          <div className="fs__lead">
            <svg className="fs__art" viewBox="0 0 96 80" aria-hidden="true">
              <rect x="16" y="14" width="64" height="12" rx="4" fill="var(--palette-orange)" />
              <rect x="26" y="8" width="18" height="10" rx="3" fill="var(--palette-slate)" />
              <rect x="52" y="8" width="18" height="10" rx="3" fill="var(--palette-red)" />
              <path d="M10 28a4 4 0 0 1 4-4h22l6 6h40a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="var(--palette-mix-apricot)" stroke="var(--palette-brown)" strokeWidth="2" />
            </svg>
            <p>{text.lead}</p>
          </div>
        )}

        {/* Блок сворачивается по высоте, когда принята последняя рекомендация (Collapse держит прежнее содержимое, пока уходит) */}
        <Collapse open={recommended.length > 0} gap={collection ? 'var(--document-gap)' : 'var(--space-4)'}>
          {recommended.length > 0 && (
            <ListPanel collection={collection} title={collection ? 'Рекомендованные сборники' : 'Рекомендованные папки'}>
              <ul ref={recList} className={collection ? 'collection-rows' : 'fs__rec'}>
                {recommended.map((r) => (
                  <li key={r.name} className="fs-rec" data-row={r.name}>
                    <span className="fs-rec__text">
                      <span className="fs-rec__name">{r.name}</span>
                      <span className="fs-rec__note">{r.note}</span>
                    </span>
                    <button
                      type="button"
                      className="fs-rec__add"
                      aria-label={`Добавить ${collection ? 'сборник' : 'папку'} «${r.name}»`}
                      onClick={() =>
                        addFolderWith(
                          scope,
                          r.name,
                          'ids' in r ? r.ids : chats.filter((c) => !c.favorites && !c.archived && r.pick(c)).map((c) => c.id),
                        )
                      }
                    >
                      Добавить
                    </button>
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
        </Collapse>

        <ListPanel collection={collection} title={scope === 'tests' ? 'Порядок папок' : text.title}>
          <ul ref={list} className={collection ? 'collection-rows' : 'fs__list'}>
            {sections.map((id) => {
              const folder = folders.find((item) => item.id === id);
              const label = folder?.name ?? getFolder(scope, id)?.name ?? text.all;
              return (
                <li key={id} className="fs-row" data-id={id}>
                  <span className="fs-row__grip" role="button" tabIndex={0} aria-label={`Переставить «${label}»`}
                    onPointerDown={(e) => grab(e, id)}
                    onKeyDown={(e) => {
                      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                      e.preventDefault();
                      moveFolderSection(scope, id, e.key === 'ArrowUp' ? -1 : 1);
                    }}>
                    <Grip />
                  </span>
                  <button type="button" className="fs-row__body" onClick={() => navigate(folderPath(id))}>
                    <span className="fs-row__name">{label}</span>
                    {folder && (
                      <span className="fs-row__count">
                        {folder.ids.length} {plural(folder.ids.length, FOLDER_NOUNS[scope])}
                      </span>
                    )}
                  </button>
                  {folder && (
                    <button
                      type="button"
                      className="fs-row__more"
                      aria-label={`Меню ${collection ? 'сборника' : 'папки'} «${folder.name}»`}
                      onClick={(e) => setMenu({ folder, rect: e.currentTarget.getBoundingClientRect(), opener: e.currentTarget })}
                    >
                      <span />
                      <span />
                      <span />
                    </button>
                  )}
                </li>
              );
            })}
            <li data-flip>
              <button type="button" className="fs-row fs-row--create" onClick={() => navigate(folderPath(createFolder(scope)))}>
                <span className="fs-row__plus" aria-hidden="true">
                  <IconPlusLine />
                </span>
                {collection ? 'Создать сборник' : 'Создать папку'}
              </button>
            </li>
          </ul>
        </ListPanel>
      </div>
      {menu && <ChipMenu anchor={menu.rect} opener={menu.opener} items={items} onClose={() => setMenu(null)} />}
      {asking && (
        <FolderRemoval
          scope={scope}
          name={asking.name}
          onConfirm={() => {
            deleteFolder(scope, asking.id);
            setAsking(null);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}

const Grip = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5 9h14M5 15h14" />
  </svg>
);

