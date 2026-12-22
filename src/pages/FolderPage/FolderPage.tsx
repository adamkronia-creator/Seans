import { collectionPaint } from '../../components/Chip/collectionPaint';
import { useFloatingSearch } from '../../utils/floatingRow';
import { CollectionHeader, CollectionIntro, CollectionPanel, CollectionSamples } from './CollectionLayout';
import { useTabAction } from '../../components/TabBar/useTabAction';
import Trash from '../../assets/icons/solar/trash-bin-trash.svg?react';
import ArrowLeft from '../../assets/icons/solar/arrow-left.svg?react';
import { useId, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { LineInput } from '../../components/LineInput/LineInput';
import { Avatar } from '../../components/Avatar/Avatar';
import { Collapse } from '../../components/EditSheet/EditSheet';
import '../../components/EditSheet/EditSheet.css';
import { Badge } from '../../components/Badge/Badge';
import { inkOn } from '../../utils/color';
import { Switch } from '../../components/Switch/Switch';
import { TONES } from '../../data/tones';
import { Frame } from '../../components/Frame/Frame';
import { IconClose } from '../../components/ChatParts/ChatIcons';
import { IconBack, IconEmoji } from '../../components/icons';
import { EmojiPanel } from '../../components/MessageInput/EmojiPanel';
import { IconCheck, IconPlusLine } from '../../components/Profile/ProfileIcons';
import { FolderRemoval } from '../../components/FolderMenu/FolderRemoval';
import { type ChatCategory } from '../../data/chats';
import { getChats } from '../../data/chatStore';
import {
  FOLDER_NAME_MAX,
  nameLength,
  deleteFolder,
  discardUntouchedFolder,
  getFolder,
  isFreshFolder,
  removeFromFolder,
  renameFolder,
  setFolderPaint,
  setFolderItems,
  useFolder,
  type Folder,
  type FolderScope,
} from '../../data/folders';
import { LibraryCard } from '../../components/LibraryCard/LibraryCard';
import { ChatEmpty } from '../../components/EmptyState/ChatEmpty';
import { SearchField } from '../../components/SearchField/SearchField';
import { Chip } from '../../components/Chip/Chip';
import { SwipePager } from '../../components/SwipePager/SwipePager';
import { SheetOverlay } from '../../components/EditSheet/SheetOverlay';
import { useSheet } from '../../components/EditSheet/useSheet';
import { useChipPill } from '../../utils/useChipPill';
import { normalize } from '../../utils/ruText';
import '../../components/TestSettings/SendSheet.css';
import { setFavorites, setTaskFavorites, useTaskFavorites, useTaskPinned, usePinned, useFavorites, LIBRARY, TASK_LIBRARY } from '../../data/library';
import { goBack, goBackBy, guardBack, navigate } from '../../router';
import { useListMotion } from '../../utils/listMotion';
import { useExitAnimation } from '../../utils/exitAnimation';
import { reducedMotion } from '../../utils/swipe';
import { useSwipeBack } from '../../utils/swipeBack';
import './FolderPage.css';
import { plainText } from '../../utils/plainText';

/** Строка в списках экрана: что это (чат, тест или задание) и как выглядит */
interface Entry {
  id: string;
  title: string;
  note: string;
  visual: ReactNode;
}

const ROLES: Record<ChatCategory, string> = { clients: 'Клиент', colleagues: 'Коллега', seminars: 'Семинар' };

const VISUAL = 48;

/** Папка, текст и счётчик используют ту же палитру, что заметки и сведения. */
function ToneGrid({ label, value, onChange }: { label: string; value?: string; onChange: (color: string) => void }) {
  return (
    <div className="fp-tones" role="radiogroup" aria-label={label}>
      {TONES.map((sw) => (
        <button
          key={sw.id}
          type="button"
          role="radio"
          aria-checked={sw.swatch === value}
          aria-label={sw.label}
          className={`fp-tone${sw.swatch === value ? ' fp-tone--active' : ''}`}
          data-monochrome={sw.id === 'white' || sw.id === 'black' || undefined}
          style={{ '--swatch': sw.swatch } as CSSProperties}
          onClick={() => onChange(sw.swatch)}
        />
      ))}
    </div>
  );
}

const paintLabels = { color: 'Цвет папки', ink: 'Цвет текста', badge: 'Цвет счётчика', badgeInk: 'Цвет цифр' };
type Paint = keyof typeof paintLabels;

type LibraryScope = Exclude<FolderScope, 'chats'>;

function Palette({ label, value, apply }: { label: string; value?: string; apply: (value?: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useExitAnimation(ref, 'parent');
  useLayoutEffect(() => {
    const palette = ref.current;
    if (!palette?.closest('.collection-page')) return;
    palette.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }, []);
  return (
    <div ref={ref} className="folder-palette" role="group" aria-label={label}>
      <div className="folder-palette__title">
        {label}
        <button type="button" onClick={() => apply()}>По умолчанию</button>
      </div>
      <ToneGrid label={label} value={value} onChange={apply} />
    </div>
  );
}

function FolderPaint({ scope, folder, onOpen }: { scope: LibraryScope; folder: Folder; onOpen: () => void }) {
  const labels = scope === 'tasks' ? { ...paintLabels, color: 'Цвет сборника' } : paintLabels;
  const [active, setActive] = useState<Paint | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const opened = active !== null;
  useEffect(() => {
    if (!opened) return;
    const close = () => setActive(null);
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const release = guardBack(close);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      release();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
    };
  }, [opened]);
  const defaults = {
    color: scope === 'tasks' ? 'var(--collection-active)' : 'var(--accent-gradient)',
    ink: folder.color ? inkOn(folder.color) : 'var(--action-primary-text)',
    badge: 'var(--color-accent-on)',
    badgeInk: folder.badge ? inkOn(folder.badge) : scope === 'tasks' ? 'var(--collection-ink)' : 'var(--action-primary)',
  };
  const apply = (value?: string) => {
    if (active) setFolderPaint(scope, folder.id, { [active]: value });
    setActive(null);
  };
  return (
    <div className="folder-paint" ref={root}>
      {scope !== 'tasks' && <h2 className="fp__heading">Оформление папки</h2>}
      {(Object.keys(paintLabels) as Paint[]).filter(key => scope === 'tasks' || key !== 'badgeInk').map(key => (
        <button type="button" className="folder-marker" key={key} aria-label={labels[key]}
          aria-expanded={key === active} onClick={() => {
            onOpen();
            setActive(key === active ? null : key);
          }}>
          <span style={{ background: folder[key] ?? defaults[key] }} />
        </button>
      ))}
      {active && <Palette label={labels[active]} value={folder[active]} apply={apply} />}
    </div>
  );
}

const collectionNotes: Record<string, string> = {
  evidence: 'Коррекция мыслей и эмоций',
  pie: 'Коррекция вины и ответственности',
  smer: 'Общая психологическая коррекция',
  should: 'Выявление долженствований',
  choice: 'Выявление желаний и мотивов',
  phrase: 'Исследование воспоминаний',
  secret: 'Выявление желаний и мотивов',
  'self-compassion': 'Снижение самокритики',
  'assertive-no': 'Развитие навыка отказа',
  'good-enough': 'Проверка ожиданий и правил',
};

function CollectionCopy({ title, note }: Pick<Entry, 'title' | 'note'>) {
  return (
    <span className="collection-copy">
      <strong>{title}</strong>
      <span>{note}</span>
    </span>
  );
}

function CollectionItems({ folder, selected, onAdd }: { folder: Folder; selected: Entry[]; onAdd: () => void }) {
  const pinned = useTaskPinned();
  const items = [...selected].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  const list = useRef<HTMLUListElement>(null);
  useListMotion(list, { leave: true, expand: true });
  const editable = folder.id !== 'all';
  return (
    <CollectionPanel title={TEXTS.tasks.selected}>
      <ul ref={list} className="collection-rows">
        {editable && (
          <li>
            <button type="button" className="collection-entry collection-add" onClick={onAdd}>
              <span className="fp__add-icon" aria-hidden="true"><IconPlusLine /></span>
              {TEXTS.tasks.add}
            </button>
          </li>
        )}
        {items.map(({ id, title, note, visual }) => (
          <li className="collection-item" data-row={id} key={id}>
            <button type="button" className="collection-entry" aria-label={title} onClick={() => navigate(`/tasks/${id}`)}>
              {visual}
              <CollectionCopy title={title} note={note} />
            </button>
            {editable && (
              <button type="button" className="fp__remove" aria-label={`Убрать «${title}» из сборника`}
                onClick={() => folder.id === 'favorites' ? setTaskFavorites([id], false) : removeFromFolder('tasks', folder.id, id)}>
                <IconClose />
              </button>
            )}
          </li>
        ))}
      </ul>
    </CollectionPanel>
  );
}

function FolderTests({ folder }: { folder: Folder }) {
  const pinned = usePinned();
  const items = LIBRARY.filter(t => folder.ids.includes(t.id))
    .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  return (
    <div className="catalog-library folder-tasks">
      <ul className="library-page__list">
        {items.map(item => (
          <LibraryCard key={item.id} test={item} favorite={false}
            onClick={() => navigate(`/tests/${item.id}`)}
            trailing={<button type="button" className="fp__remove" aria-label={`Убрать «${item.title}» из папки`}
              onClick={() => folder.id === 'favorites'
                ? setFavorites([item.id], false)
                : removeFromFolder('tests', folder.id, item.id)}><IconClose /></button>} />
        ))}
      </ul>
    </div>
  );
}

function ColorCard({ label, value, onChange }: { label: string; value: string | undefined; onChange: (color: string | undefined) => void }) {
  const last = useRef(value ?? TONES[0].swatch);
  if (value) last.current = value;
  const on = value !== undefined;
  return (
    <section className="fp__card fp-color" aria-label={label}>
      <div className="fp-color__row">
        <span className="fp-color__label">
          {label}
        </span>
        <Switch checked={on} onChange={(next) => onChange(next ? last.current : undefined)} label={label} />
      </div>
      <Collapse open>
        <ToneGrid label={label} value={value} onChange={onChange} />
      </Collapse>
    </section>
  );
}

/** Всё, что можно положить в папку раздела, в порядке раздела («Избранное» — системный чат, в папки не кладётся); чаты — текущие, с новыми группами и каналами */
function entriesOf(scope: FolderScope): Entry[] {
  if (scope === 'chats') {
    return getChats().filter((chat) => !chat.favorites && !chat.empty).map((chat) => ({
      id: chat.id,
      title: chat.name,
      note: chat.kind ? (chat.kind === 'group' ? 'Общий чат' : 'Канал') : chat.category ? ROLES[chat.category] : '',
      visual: <Avatar src={chat.avatar} size={VISUAL} />,
    }));
  }
  return (scope === 'tests' ? LIBRARY : TASK_LIBRARY).map((item) => ({
    id: item.id,
    title: item.title,
    note: scope === 'tasks' ? collectionNotes[item.id] ?? item.description : item.catalogDescription ?? item.description,
    visual: (
      <span className="fp-icon" style={{ '--tint': item.tint } as CSSProperties}>
        <img src={item.icon} alt="" loading="lazy" decoding="async" />
      </span>
    ),
  }));
}

const TEXTS: Record<FolderScope, { selected: string; add: string }> = {
  chats: { selected: 'Выбранные чаты', add: 'Добавить чаты' },
  tests: { selected: 'Выбранные тесты', add: 'Добавить тесты' },
  tasks: { selected: 'Задания в сборнике', add: 'Добавить задание' },
};

function EntryText({ entry, prefix }: { entry: Entry; prefix: string }) {
  return (
    <span className={`${prefix}__text`}>
      <span className={`${prefix}__title`}>{entry.title}</span>
      {entry.note && <span className={`${prefix}__note`}>{entry.note}</span>}
    </span>
  );
}

interface PickProps {
  scope: FolderScope;
  folder: Folder;
  entries: Entry[];
  onClose: () => void;
}

/**
 * Окно выбора, как «Добавить чаты» в Telegram: все чаты (тесты, задания) списком с галочками, уже выбранные отмечены.
 * Снять отметку тоже можно — так же, как убрать строку на самом экране. Применяется по «Готово».
 */
function PickSheet({ scope, folder, entries, onClose }: PickProps) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(folder.ids));
  const text = TEXTS[scope];

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const save = () => {
    const ids = entries.map((e) => e.id).filter((id) => chosen.has(id));
    if (folder.id === 'favorites') {
      const set = scope === 'tests' ? setFavorites : setTaskFavorites;
      set(folder.ids.filter(id => !chosen.has(id)), false);
      set(ids, true);
    } else {
      setFolderItems(scope, folder.id, ids);
    }
    onClose();
  };

  const rows = (items: Entry[], list?: RefObject<HTMLUListElement>) => (
    <ul className="fp-pick" aria-label={text.add} ref={list}>
      {items.map((entry) => {
        const on = chosen.has(entry.id);
        return (
          <li key={entry.id} data-row={entry.id}>
            <button type="button" role="checkbox" aria-checked={on} className="fp-pick__row" onClick={() => toggle(entry.id)}>
              <span className={`fp-pick__box${on ? ' fp-pick__box--on' : ''}`} aria-hidden="true">
                <IconCheck />
              </span>
              {entry.visual}
              {scope === 'tasks' ? <CollectionCopy title={entry.title} note={entry.note} /> : <EntryText entry={entry} prefix="fp-pick" />}
            </button>
          </li>
        );
      })}
    </ul>
  );

  if (scope !== 'chats') {
    return <LibraryPicker scope={scope} entries={entries} chosen={chosen} rows={rows} onClose={onClose} save={save} />;
  }

  return (
    <Frame
      title={text.add}
      subtitle={`Выбрано ${chosen.size} из ${entries.length}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="sheet__button" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="sheet__button sheet__button--primary" onClick={save}>
            Готово
          </button>
        </>
      }
    >
      <section className="sheet__card">
        {rows(entries)}
      </section>
    </Frame>
  );
}

function LibraryPicker({ scope, entries, chosen, rows, onClose, save }: {
  scope: LibraryScope;
  entries: Entry[];
  chosen: ReadonlySet<string>;
  rows: (items: Entry[], list?: RefObject<HTMLUListElement>) => ReactNode;
  onClose: () => void;
  save: () => void;
}) {
  useSheet(onClose);
  const dockId = useId();
  const collection = scope === 'tasks';
  const favorites = useFavorites();
  const name = scope === 'tests' ? 'Тесты' : 'Задания';
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const { row, onPosition } = useChipPill(`folder-${scope}`);
  const sheet = useRef<HTMLDivElement>(null);
  const { search, collapsed, sync, follow } = useFloatingSearch(sheet);
  useLayoutEffect(() => {
    if (!collection) return;
    const active = sheet.current?.querySelector<HTMLElement>('.swipe-pager__page:not([inert]) .send-sheet__recipients');
    sync(active ?? null);
  }, [collection, query, sync]);
  const term = normalize(query);
  const picked = useRef<HTMLUListElement>(null);
  useListMotion(picked, { leave: true, expand: true, view: term });
  const matches = entries.filter(e => normalize(e.title + ' ' + e.note).includes(term));
  const groups = [
    { name: collection ? 'Все материалы' : 'Все', items: matches },
    { name: 'Выбранные', items: matches.filter(e => chosen.has(e.id)) },
    ...(collection ? [] : [{ name: 'Избранное', items: matches.filter(e => favorites.has(e.id)) }]),
  ];
  const pages = groups.map(({ name, items }, tab) => ({
    key: name,
    node: (
      <div className="send-sheet__recipients" data-sheet-scroll key={term}
        onScroll={collection && tab === index ? (event) => sync(event.currentTarget) : undefined}>
        {(items.length > 0 || (collection && tab === 1)) && rows(items, collection && tab === 1 ? picked : undefined)}
        {!items.length && (collection && term ? (
          <ChatEmpty scene="search" title="Ничего не найдено" />
        ) : (
          <p className="send-empty">
            {term ? `${name} не найдены` : collection && tab === 1 ? 'Вы пока не выбрали задания'
              : scope === 'tests' ? 'Здесь пока нет тестов' : 'Здесь пока нет заданий'}
          </p>
        ))}
      </div>
    ),
  }));
  return (
    <SheetOverlay onClose={onClose} keyboardOverlay={collection}>
      <div ref={sheet} className="sheet send-sheet folder-picker" data-with-tabs={collection || undefined}
        aria-owns={collection ? dockId : undefined} role="dialog" aria-modal="true" aria-label={TEXTS[scope].add}>
        <div className="send-sheet__filters sheet-menu-search">
          <div className="send-sheet__search" ref={search} {...({ inert: collapsed ? '' : undefined } as object)}>
            <SearchField value={query} onChange={setQuery} placeholder={scope === 'tests' ? 'Поиск по тестам' : 'Поиск по заданиям'} onClear={() => setQuery('')} />
          </div>
          <div className="screen-header__chips send-sheet__folders" ref={row} role="group" aria-label={name} data-hscroll>
            <span className="chips-pill" aria-hidden="true" />
            {groups.map(({ name, items }, tab) => (
              <Chip key={name} follow tone="chat" active={tab === index} count={collection && (tab === 0 || term) ? undefined : items.length} onClick={() => setIndex(tab)}>{name}</Chip>
            ))}
          </div>
        </div>
        <div className="send-sheet__content">
          <SwipePager className="send-sheet__pager" pages={pages} index={index} onPosition={(position, via) => {
            if (collection) follow('.send-sheet__pager .swipe-pager__track', position, via);
            onPosition(position, via);
          }} onIndexChange={setIndex} />
          {!collection && (
            <div className="sheet__footer send-sheet__batch">
              <button type="button" className="sheet__button" onClick={onClose}>Отмена</button>
              <button type="button" className="sheet__button sheet__button--primary" onClick={save}>
                Готово <Badge count={chosen.size} showZero variant="inverse" />
              </button>
            </div>
          )}
        </div>
      </div>
      {collection && <CollectionDock id={dockId} count={chosen.size} cancel={onClose} save={save} />}
    </SheetOverlay>
  );
}

function CollectionDock({ id, count, cancel, save }: {
  id: string; count: number; cancel: () => void; save: () => void;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useTabAction({ icon: 'done', label: 'Готово', host, disabled: false, onClick: save, onLeave: cancel });
  return (
    <div id={id} ref={setHost} className="action-dock filter-dock" data-no-swipe="">
      <div className="settings-actions">
        <button type="button" onClick={cancel}>Отмена</button>
        <button type="button" onClick={save}>Готово <Badge count={count} showZero /></button>
      </div>
    </div>
  );
}

function FolderEmoji({ onPick }: { onPick: (emoji: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useExitAnimation(ref, 'parent');
  return <div ref={ref} className="fp__emoji-panel" data-exit-transform=""><EmojiPanel onPick={onPick} /></div>;
}

function FolderDone() {
  useTabAction({ icon: 'done', label: 'Готово', disabled: false, onClick: () => goBack('/') });
  return null;
}

interface FolderPageProps {
  scope: FolderScope;
  id: string;
}

/**
 * «Настроить папку» (как в Telegram): название со счётчиком оставшихся букв, выбранные чаты, тесты или задания с кнопкой
 * «Добавить» и «Удалить папку». Правки сохраняются сразу, как печатаешь, поэтому «Готово» просто возвращает к списку.
 * Новая папка (из меню «Все») открывается сюда же, с курсором в названии; если в ней так ничего и не тронули, при выходе она убирается.
 */
export function FolderPage({ scope, id }: FolderPageProps) {
  const stored = useFolder(scope, id);
  const automatic = id === 'all' || id === 'favorites';
  const testFavorites = useFavorites();
  const taskFavorites = useTaskFavorites();
  const favorites = scope === 'tests' ? testFavorites : taskFavorites;
  // Папку удалили на этом экране, а он ещё уезжает: пока идёт переход, показываем её последний вид
  const last = useRef(stored);
  if (stored) last.current = stored;
  const current = stored ?? last.current;
  const folder = current && id === 'favorites' ? { ...current, ids: Array.from(favorites) } : current;

  const [name, setName] = useState(folder?.name ?? '');
  const [picking, setPicking] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [entries] = useState(() => entriesOf(scope));
  const [created] = useState(() => isFreshFolder(id));
  const field = useRef<HTMLTextAreaElement>(null);

  // Новая папка: сразу пишем название поверх «Новая папка»
  useLayoutEffect(() => {
    if (!created) return;
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, [created]);

  // Вышли с экрана, ничего не тронув: созданная папка убирается. Проверка с отсрочкой, потому что в режиме разработки
  // React размонтирует экран «понарошку» и тут же возвращает его
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.setTimeout(() => {
        if (!mounted.current) discardUntouchedFolder(scope, id);
      }, 0);
    };
  }, [scope, id]);

  useEffect(() => {
    if (scope === 'tasks' && emojiOpen) return guardBack(() => setEmojiOpen(false));
  }, [scope, emojiOpen]);

  // Свайп вправо — назад; поля ввода жест не трогает (см. utils/swipeBack.ts)
  useSwipeBack('.fp', !picking && !asking, () => goBack('/'));

  if (!folder) return null;
  const text = TEXTS[scope];
  const inFolder = new Set(folder.ids);
  const selected = entries.filter((e) => id === 'all' || inFolder.has(e.id));

  const rename = (value: string) => {
    // Лишнее за пределом обрезается по знакам: эмодзи не рвётся пополам
    const cut = Array.from(value).slice(0, FOLDER_NAME_MAX).join('');
    setName(cut);
    renameFolder(scope, id, cut);
  };

  /** Эмодзи встаёт в место курсора (или в конец); если названию не хватает места, не вставляется */
  const insertEmoji = (emoji: string) => {
    const el = field.current;
    const chars = Array.from(name);
    // Положение курсора в кодовых единицах переводим в знаки
    const at = el ? Array.from(name.slice(0, el.selectionStart ?? name.length)).length : chars.length;
    const end = el ? Array.from(name.slice(0, el.selectionEnd ?? name.length)).length : chars.length;
    const next = [...chars.slice(0, at), emoji, ...chars.slice(end)];
    if (next.length > FOLDER_NAME_MAX) return;
    const value = next.join('');
    rename(value);
    const caret = [...chars.slice(0, at), emoji].join('').length;
    window.requestAnimationFrame(() => el?.setSelectionRange(caret, caret));
  };

  const remove = () => {
    deleteFolder(scope, id);
    if (scope !== 'tasks') return goBack('/');
    setAsking(false);
    goBackBy(1, '/tasks/');
  };

  const collection = scope === 'tasks';
  const paint = collection ? collectionPaint(folder.color, folder.ink) : undefined;
  const preview = (active: boolean) => (
    <span
      className="fp__preview"
      style={{
        '--preview-bg': active ? folder.color ?? (collection ? 'var(--collection-active)' : undefined) : paint?.tint,
        '--preview-ink': active ? folder.ink ?? (folder.color ? inkOn(folder.color) : undefined)
          : paint?.mutedInk,
        '--badge-bg': folder.badge,
        '--badge-on': folder.badgeInk ?? (folder.badge ? inkOn(folder.badge) : undefined),
      } as CSSProperties}
      data-paint-badge={folder.badge}
      data-paint-digits={folder.badgeInk}
      aria-hidden="true"
    >
      <span className="fp__preview-text">{folder.name}</span>
      {/* Пример счётчика: 12 непрочитанных, чтобы цвет счётчика было видно сразу */}
      <Badge count={scope !== 'chats' ? selected.length : 12} showZero={!collection} variant={active ? 'inverse' : 'neutral'} />
    </span>
  );
  const colors = (
    <>
      <ColorCard label="Цвет папки" value={folder.color} onChange={(color) => setFolderPaint(scope, id, { color })} />
      <ColorCard label="Цвет текста" value={folder.ink} onChange={(ink) => setFolderPaint(scope, id, { ink })} />
      <ColorCard label="Цвет счётчика" value={folder.badge} onChange={(badge) => setFolderPaint(scope, id, { badge })} />
    </>
  );
  const nameField = (
    <label className={collection ? 'collection-field' : 'fp__field'}>
      {scope === 'chats' && <span className="fp__heading">Название папки</span>}
      <span className="fp__input-row">
        <LineInput
          ref={field}
          className="fp__input"
          aria-label={collection ? 'Название сборника' : 'Название папки'}
          value={name}
          placeholder="Например, Практика"
          {...plainText}
          enterKeyHint="done"
          onFocus={() => setEmojiOpen(false)}
          onChange={(e) => rename(e.target.value)}
          // Пустое название не сохраняется: поле возвращает последнее сохранённое
          onBlur={() => setName(getFolder(scope, id)?.name ?? name)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {!collection && <span className="fp__counter" aria-label={`Можно ввести ещё ${FOLDER_NAME_MAX - nameLength(name)}`}>
          {FOLDER_NAME_MAX - nameLength(name)}
        </span>}
        <button
          type="button"
          className="fp__emoji"
          aria-label="Эмодзи"
          aria-expanded={emojiOpen}
          // Нажатие не уводит фокус с поля: иначе при потере фокуса название сбрасывалось бы
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            setEmojiOpen((v) => !v);
            // Панель вместо клавиатуры: поле остаётся с курсором, но экранную клавиатуру не поднимает
            if (!emojiOpen) field.current?.blur();
          }}
        >
          <IconEmoji />
        </button>
      </span>
    </label>
  );
  return (
    <section className={`fp fp--settings${collection ? ' collection-page test-document task-document' : ''}`}
      data-task-folders={scope === 'tests' || undefined} data-emoji={emojiOpen ? '' : undefined}>
      {(!collection || (!picking && !asking)) && <FolderDone />}
      {collection ? <CollectionHeader /> : (
        <header className="fp__header">
          <button type="button" className="fp__back" aria-label="Назад" onClick={() => goBack('/')}>
            {scope !== 'chats' ? <ArrowLeft /> : <IconBack />}
          </button>
          {scope === 'chats' && preview(true)}
          <div className="fp__who">
            <h1 className="fp__title">{scope !== 'chats' && created ? 'Новая папка' : 'Настройка папки'}</h1>
            {scope !== 'chats' && <p className="fp__subtitle">{scope === 'tests' ? 'Диагностика' : 'Практика'}</p>}
          </div>
          {scope !== 'chats' && preview(true)}
        </header>
      )}

      <div className="fp__scroll">
        {collection ? (
          <>
            <CollectionIntro>
              <CollectionSamples>
                <div>{preview(true)}Активный</div>
                <div>{preview(false)}Неактивный</div>
              </CollectionSamples>
            </CollectionIntro>
            <CollectionPanel title="Оформление"
              action={<FolderPaint scope={scope} folder={folder} onOpen={() => setEmojiOpen(false)} />}>
              {nameField}
            </CollectionPanel>
            <CollectionItems folder={folder} selected={selected} onAdd={() => setPicking(true)} />
          </>
        ) : (
          <>
            <section className="fp__card fp-name" aria-label={scope !== 'chats' ? 'Оформление папки' : 'Название папки'}>
              {scope !== 'chats' && <FolderPaint scope={scope} folder={folder} onOpen={() => setEmojiOpen(false)} />}
              {nameField}
            </section>

            {scope === 'chats' && colors}
            {id !== 'all' && <section className="fp__card" aria-labelledby="fp-selected">
              <h2 id="fp-selected" className="fp__heading fp__heading--pad">
                {text.selected}
              </h2>
              <button type="button" className="fp__add" onClick={() => setPicking(true)}>
                <span className="fp__add-icon" aria-hidden="true">
                  <IconPlusLine />
                </span>
                {text.add}
              </button>
              {selected.length > 0 && (scope !== 'chats' ? <FolderTests folder={folder} /> : (
                <ul className="fp__list">
                  {selected.map((entry) => (
                    <li key={entry.id} className="fp__row">
                      {entry.visual}
                      <EntryText entry={entry} prefix="fp-row" />
                      <button
                        type="button"
                        className="fp__remove"
                        aria-label={`Убрать «${entry.title}» из папки`}
                        onClick={() => removeFromFolder(scope, id, entry.id)}
                      >
                        <IconClose />
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </section>}
          </>
        )}
      </div>

      {!automatic && !emojiOpen && (
        <div className="fp__actions settings-actions">
          <button type="button" aria-haspopup="dialog" onClick={() => setAsking(true)}>
            <Trash aria-hidden="true" />Удалить
          </button>
        </div>
      )}

      {emojiOpen && <FolderEmoji onPick={insertEmoji} />}
      {picking && <PickSheet scope={scope} folder={folder} entries={entries} onClose={() => setPicking(false)} />}
      {asking && (
        <FolderRemoval scope={scope} name={folder.name} onConfirm={remove} onClose={() => setAsking(false)} />
      )}
    </section>
  );
}
