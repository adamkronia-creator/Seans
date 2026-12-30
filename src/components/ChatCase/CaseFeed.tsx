import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { blocksToText, paragraphsToText, textToBlocks, textToParagraphs, type CaseSection } from '../../data/case';
import type { CaseNote } from '../../data/notes';
import { addNote, addSection, CLIENT_CHAT, moveEntries, setEntryPin, updateNote, updateSection, useClientData } from '../../data/clientStore';
import { tabOptions, useChatTabs, type CaseKind, type SectionId, type TabOptions } from '../../data/chatTabs';
import { getDraft, saveDraft } from '../../data/chatSession';
import { toneOf } from '../../data/tones';
import { guardBack } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { parseBlocks, RichBlocks } from '../../utils/richText';
import { Frame, FrameLineField } from '../Frame/Frame';
import { EditSheet, type EditValues } from '../EditSheet/EditSheet';
import { SearchField } from '../SearchField/SearchField';
import { IconCaseEdit, IconPlus } from '../icons';
import { IconCopy, IconTrash, IconTickSingle } from '../ChatParts/ChatIcons';
import List from '../../assets/icons/solar/list.svg?react';
import Pin from '../../assets/icons/solar/pin.svg?react';
import { ChatItemPin, ChatItemCheck } from '../ChatItem/ChatItem';
import { MessageInput } from '../MessageInput/MessageInput';
import { Chip } from '../Chip/Chip';
import { chipGreen } from '../Chip/collectionPaint';
import { useChipPill } from '../../utils/useChipPill';
import { useChipsDrag } from '../../utils/tabNav';
import { reducedMotion } from '../../utils/swipe';
import { toRichParagraphs } from '../../utils/paragraphs';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import { usePick } from './ChatCase';
import { caseIcon } from './caseIcons';
import './CaseFeed.css';

interface FeedProps {
  kind: CaseKind;
  tabId: SectionId;
  chatId: string;
  active: boolean;
  selected: string[] | null;
  onPick: (id: string) => void;
  onSource: (id: string) => void;
  onSelect: (ids: string[] | null) => void;
  onCopy: () => void;
  onDelete: () => void;
}

type Entry = CaseNote | CaseSection;

function draftMeta(key: string): Partial<EditValues> {
  try {
    const value = JSON.parse(getDraft(key + ':meta'));
    if (Array.isArray(value?.tags) && (!value.rows || Array.isArray(value.rows))
        && (value.folder === undefined || typeof value.folder === 'string')) return value;
  } catch { /* Нет сохранённых полей. */ }
  return {};
}
const fold = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const body = (entry: Entry) => 'paragraphs' in entry ? paragraphsToText(entry.paragraphs) : blocksToText(entry.blocks ?? []);
const fields = (entry: Entry) => 'rows' in entry ? entry.rows ?? [] : [];
const summary = (entry: Entry, full = false) => [...fields(entry).map(r => r.label + ' — ' + r.value), body(entry)]
  .filter(Boolean).join(' · ').replace(/(\*\*|__|~~)/g, '').replace(full ? /[ \t]+/g : /\s+/g, ' ');
const shortDate = (date: string) => {
  const [day, month] = date.split('.');
  const name = 'янв фев мар апр мая июн июл авг сен окт ноя дек'.split(' ')[Number(month) - 1];
  return name ? Number(day) + ' ' + name : date;
};

function Badge({ entry }: { entry: Entry }) {
  const icon = caseIcon(entry.icon);
  const tone = toneOf(entry.tone);
  return icon ? <span className="cf-icon" style={{ background: tone.bg, color: tone.fg }}>
    <svg aria-hidden="true" style={{ filter: tone.iconFilter }}><use href={icon.href} /></svg>
  </span> : null;
}

function EntryRow({ entry, options, selected, onPick, open }: {
  entry: Entry; options: TabOptions; selected: string[] | null; onPick: FeedProps['onPick']; open: () => void;
}) {
  const pick = usePick(entry.id, { selecting: !!selected, onPick }, true, true);
  const checked = selected?.includes(entry.id);
  const full = options.lines === 'full';
  const preview = (options.kind === 'notes' || options.previews !== false) && summary(entry, full);
  const textOnly = options.icons === false;
  const icon = !textOnly && !!entry.icon;
  return <li className={checked ? 'chat-item chat-item--selected' : 'chat-item'}>
    <button type="button" className="chat-item__button cf-row" data-pinned={entry.pinned || undefined}
      aria-pressed={checked} {...pick} onClick={() => selected ? onPick(entry.id) : open()}
      aria-keyshortcuts="Shift+Enter" onKeyDown={e => {
        if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); onPick(entry.id); }
      }}>
      {icon && <Badge entry={entry} />}
      {(icon || !!selected) && <ChatItemCheck />}
      <span className="chat-item__body">
        <span className="chat-item__row chat-item__row--top">
          <span className="chat-item__title">
            <span className="chat-item__name">{entry.title}</span>
            {entry.pinned && <ChatItemPin label={options.kind === 'notes' ? 'Закреплена' : 'Закреплено'} />}
          </span>
          {!textOnly && options.dates !== false && entry.updated && <span className="chat-item__time">{shortDate(entry.updated)}</span>}
        </span>
        {preview && <span className="chat-item__row chat-item__row--bottom">
          <span className="chat-item__preview cf-preview" style={{ WebkitLineClamp: full ? 'unset' : options.lines ?? 2,
            whiteSpace: full ? 'pre-wrap' : undefined }}>{preview}</span>
        </span>}
        {!textOnly && options.tags !== false && !!entry.tags?.length && <span className="chat-item__row chat-item__row--bottom">
          <span className="chat-item__preview cf-tags">{entry.tags.map(tag => '#' + tag).join('  ')}</span>
        </span>}
      </span>
    </button>
  </li>;
}

function Collections({ folders, entries, value, onChange }: { folders: string[]; entries: Entry[]; value: string; onChange: (value: string) => void }) {
  const { row, onPosition } = useChipPill(JSON.stringify(folders));
  const counts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const { folder } of entries) if (folder) totals.set(folder, (totals.get(folder) ?? 0) + 1);
    return totals;
  }, [entries]);
  useChipsDrag(row);
  const index = folders.indexOf(value) + 1;
  const previous = useRef(index);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = index;
    if (reducedMotion() || from === index || from > folders.length) {
      onPosition(index);
      return;
    }
    const start = performance.now();
    let frame: number;
    const move = (now: number) => {
      const t = 1 - (1 - Math.min(1, (now - start) / 220)) ** 3;
      onPosition(index, { from, to: index, t });
      if (t < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [index, folders, onPosition]);
  return <div className="sticky-tabs" data-no-page-swipe="">
    <div className="section-tabs">
      <div ref={row} className="screen-header__chips" role="group" aria-label="Сборники" data-hscroll="">
        <span className="chips-pill" aria-hidden="true" />
        {['', ...folders].map(folder => <Chip key={folder} follow tone="chat" paint={chipGreen}
          count={folder ? counts.get(folder) : entries.length} active={folder === value} onClick={() => onChange(folder)}>{folder || 'Все'}</Chip>)}
      </div>
    </div>
  </div>;
}

function Contents({ entries, current, onOpen, onClose, create }: {
  create?: { label: string; run: () => void };
  entries: Entry[]; current?: string; onOpen: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const results = entries.map((entry, i) => ({ entry, i })).filter(({ entry }) => fold(entry.title).includes(fold(query.trim())));
  return <Frame title="Оглавление" onClose={onClose} className="cf-contents">
    {create && <button className="cf-option cf-create" type="button" onClick={create.run}><IconPlus />{create.label}</button>}
    {!!entries.length && <SearchField inline value={query} onChange={setQuery} placeholder="Поиск по заголовкам" />}
    {!!entries.length && !results.length && <p className="cf-empty">Ничего не найдено</p>}
    {!!results.length && <div className="sheet__card">
      {results.map(({ entry, i }) => <button type="button" key={entry.id}
        className="cf-option" aria-current={entry.id === current} onClick={() => onOpen(entry.id)}>
        <span>{String(i + 1).padStart(2, '0')}</span>{entry.title}
        {entry.id === current && <IconTickSingle />}
      </button>)}
    </div>}
  </Frame>;
}

function FolderSheet({ folders, move, onClose }: { folders: string[]; move: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return <Frame title="Переместить в папку" onClose={onClose}
    action={{ label: 'Переместить', run: () => move(name), disabled: !name.trim() }}>
    <FrameLineField label="Название папки" placeholder="Новая папка" maxLength={40} value={name} onChange={e => setName(e.target.value)} />
    <div className="sheet__card">
      {folders.map(folder => <button key={folder} className="cf-option" type="button" onClick={() => move(folder)}><Folder />{folder}</button>)}
      <button className="cf-option" type="button" onClick={() => move('')}>Без папки</button>
    </div>
  </Frame>;
}

export function CaseFeed({ kind, tabId, chatId, selected, active, onPick, onSelect, onSource, onDelete, onCopy }: FeedProps) {
  const { notes, caseSections, caseSaveError } = useClientData();
  const options = tabOptions(useChatTabs(chatId), tabId);
  const note = kind === 'notes';
  const tagsOn = options.tags !== false;
  const foldersOn = options.collections !== false;
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('');
  const [opened, setOpened] = useState<string>();
  const [panel, setPanel] = useState<'new' | 'edit' | 'contents' | 'folder'>();
  const close = () => setPanel(undefined);
  const draft = `case:${tabId}:${chatId}`;
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [finding, setFinding] = useState(false);
  const dismiss = useCallback(() => {
    search.current?.blur();
    setFinding(false);
    setQuery('');
  }, []);
  const entries = useMemo(() => {
    const source: Entry[] = note ? notes : caseSections;
    const mine = source.filter(e => (e.chatId ?? CLIENT_CHAT) === chatId && (e.tabId ?? kind) === tabId);
    if (note) mine.reverse();
    return [...mine.filter(e => e.pinned), ...mine.filter(e => !e.pinned)];
  }, [notes, caseSections, chatId, tabId, kind, note]);
  const topics = useMemo(() => [...new Map(entries.flatMap(e => e.tags ?? []).map(t => [fold(t), t])).values()]
    .sort((a, b) => a.localeCompare(b, 'ru')), [entries]);
  const folders = useMemo(() => [...new Set(entries.flatMap(e => e.folder ? [e.folder] : []))].sort(), [entries]);
  const current = entries.find(e => e.id === opened);
  const editing = panel === 'edit' ? current : undefined;
  const needle = fold(query.trim());
  const shown = entries.filter(e => (!foldersOn || !folder || folder === e.folder)
    && (!needle || fold([e.title, summary(e), foldersOn ? e.folder : '',
      ...(tagsOn ? e.tags ?? [] : []).map(t => '#' + t)].join(' ')).includes(needle)));
  const reset = () => { dismiss(); setFolder(''); };
  const toList = () => setOpened(undefined);
  const reading = !!current && active;
  const searching = finding && !current && !selected && active && !!entries.length;
  useBackHandler(searching, dismiss);
  useEffect(() => searching ? guardBack(dismiss) : undefined, [searching, dismiss]);
  useEffect(() => {
    if (!active || current || selected || !entries.length) setFinding(false);
  }, [active, current, selected, entries.length]);
  useBackHandler(reading, toList);
  useEffect(() => reading ? guardBack(() => setOpened(undefined)) : undefined, [reading]);
  useEffect(() => {
    if (!active) setPanel(undefined);
  }, [active]);
  useEffect(() => {
    if (folder && (!foldersOn || !folders.includes(folder))) setFolder('');
  }, [folder, foldersOn, folders]);

  const save = ({ title = '', text = '', tags, icon, tone, rows, folder: target }: EditValues) => {
    const meta = {
      title, tags: tagsOn ? tags : editing?.tags ?? tags,
      ...(foldersOn && { folder: target }),
      icon: editing && options.icons === false ? editing.icon : icon ?? null,
      tone: editing && options.icons === false ? editing.tone : tone ?? null,
    };
    if (editing) {
      if (foldersOn && folder && target !== folder) setFolder(target ?? '');
      if (note) updateNote(editing.id, { ...meta, paragraphs: textToParagraphs(text) });
      else updateSection(editing.id, { ...meta, rows, blocks: textToBlocks(text) });
    } else {
      const input = { ...meta, text, rows, tabId };
      const id = note ? addNote(chatId, input) : addSection(chatId, input);
      saveDraft(draft, '');
      saveDraft(draft + ':title', '');
      saveDraft(draft + ':meta', '');
      reset();
      if (list.current) list.current.scrollTop = 0;
      if (id) setOpened(id);
    }
    close();
  };
  const createLabel = getDraft(draft + ':title') || getDraft(draft) || getDraft(draft + ':meta')
    ? 'Продолжить' : note ? 'Новая заметка' : 'Добавить сведения';
  const quickNote = (value: string) => {
    const [first, ...rest] = value.split('\n');
    const text = rest.length ? rest.join('\n') : value;
    const title = rest.length ? first : new Date().toLocaleString('ru-RU', {
      day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    });
    addNote(chatId, { title, text: toRichParagraphs(text), tabId, folder: folder || undefined });
    dismiss();
    toList();
    if (list.current) list.current.scrollTop = 0;
  };
  const allPicked = shown.length > 0 && shown.every(e => selected?.includes(e.id));
  const placeholder = note ? 'Поиск по заметкам' : 'Поиск по сведениям';

  return <div className="cf" data-kind={kind} data-searching={searching || undefined}>
    {caseSaveError && <p className="cf-error" role="alert">Записи доступны до перезагрузки. Скопируйте изменения перед выходом.</p>}
    <div ref={list} className="cf-scroll cf-browser messages messages--dialogs" data-collections="" hidden={!!current}>
      {!!entries.length && !selected && <>
        <div className="list-search">
          <SearchField inline inputRef={search} value={query} onChange={setQuery} placeholder={placeholder}
            onFocus={() => { setFinding(true); if (list.current) list.current.scrollTop = 0; }}
            onDismiss={searching ? dismiss : undefined} onKeyDown={e => {
              if (e.key === 'Enter') search.current?.blur();
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); }
            }} />
        </div>
        {foldersOn && !!folders.length && <Collections entries={entries} folders={folders} value={folder}
          onChange={value => { if (!query) setFinding(false); setFolder(value); if (list.current) list.current.scrollTop = 0; }} />}
      </>}
      {selected && <div className="cf-tools">
        <span>В списке · {shown.length}</span>
        <button type="button" onClick={() => onSelect(allPicked ? null : shown.map(e => e.id))}>{allPicked ? 'Снять выбор' : 'Выбрать всё'}</button>
      </div>}
      {shown.length ? <ul className="chat-list cf-list" data-list-size="medium">{shown.map(entry => <EntryRow key={entry.id} entry={entry}
        options={options} selected={selected} onPick={onPick} open={() => setOpened(entry.id)} />)}</ul> :
        <div className="cf-empty"><List />
          <strong>{entries.length ? 'Ничего не найдено' : note ? 'Заметок пока нет' : 'Сведений пока нет'}</strong>
          {entries.length ? <button type="button" onClick={reset}>Сбросить фильтры</button> : note ? 'Напишите внизу или откройте оглавление.' : 'Добавьте первую запись кнопкой внизу.'}
        </div>}
    </div>

    {current && <article className="cf-scroll cf-reader" key={current.id}>
      <div className="cf-tools">
        <button type="button" onClick={toList}><List />К списку</button>
        {note && <button type="button" onClick={() => setPanel('edit')}><IconCaseEdit />Изменить</button>}
        <button type="button" aria-pressed={!!current.pinned} onClick={() => { setEntryPin(kind, current.id); if (list.current) list.current.scrollTop = 0; }}><Pin />{current.pinned ? 'Открепить' : 'Закрепить'}</button>
      </div>
      <div className="cf-heading">{options.icons !== false && <Badge entry={current} />}<h2>{current.title}</h2></div>
      {current.updated && options.dates !== false && <p className="cf-date">Обновлено {current.updated}</p>}
      <div className="cf-chips" data-hscroll="">
        {foldersOn && current.folder && <button type="button" onClick={() => { reset(); setFolder(current.folder!); toList(); if (list.current) list.current.scrollTop = 0; }}><Folder />{current.folder}</button>}
        {tagsOn && current.tags?.map(t => <button type="button" key={t} onClick={() => { reset(); setQuery('#' + t); toList(); if (list.current) list.current.scrollTop = 0; }}>#{t}</button>)}
      </div>
      {!!fields(current).length && <dl>{fields(current).map((field, i) =>
        <div key={i}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
      <div className="prose-flow"><RichBlocks blocks={parseBlocks(body(current))} textClass="case-card__text" listClass="case-card__list" /></div>
      {current.sourceMessage && <button type="button" className="cf-link" onClick={() => onSource(current.sourceMessage!)}>К сообщению</button>}
    </article>}

    {note && !selected ? <MessageInput draftId={'quick:' + draft} placeholder="Заметка" active={active && !panel}
      noAttach onContents={() => setPanel('contents')} onSend={quickNote} /> : <div className="cf-dock">
      {selected ? <>
        <button type="button" disabled={!selected.length} onClick={onCopy}><IconCopy />Копировать</button>
        {foldersOn && <button type="button" disabled={!selected.length} onClick={() => setPanel('folder')}><Folder />В папку</button>}
        <button type="button" disabled={!selected.length} className="cf-danger" onClick={onDelete}><IconTrash />Удалить</button>
      </> : <>
        {!!entries.length && <button type="button" onClick={() => setPanel('contents')}><List />Оглавление</button>}
        <button type="button" className="cf-primary" onClick={() => setPanel(current ? 'edit' : 'new')}>
          {current ? <><IconCaseEdit />Изменить</> : <><IconPlus />{createLabel}</>}
        </button>
      </>}
    </div>}
    {active && (panel === 'new' || editing) && <EditSheet heading={editing ? 'Редактирование' : note ? 'Новая заметка' : 'Новые сведения'}
      draft={editing ? undefined : draft} suggestions={topics} showIcon={options.icons} showTags={tagsOn}
      folders={foldersOn ? folders : undefined} initial={{
        folder: editing ? editing.folder : folder,
        title: editing?.title ?? getDraft(draft + ':title'), text: editing ? body(editing) : getDraft(draft),
        icon: editing ? editing.icon : note ? 'notebook' : 'info', tone: editing ? editing.tone : note ? 'mix-orchid' : 'blue',
        tags: editing?.tags ?? [], rows: note ? undefined : editing ? fields(editing) : [],
        ...(!editing && draftMeta(draft)),
      }} onClose={close} onSave={save} />}
    {active && panel === 'contents' && <Contents entries={entries}
      create={note ? { label: createLabel, run: () => setPanel('new') } : undefined} current={opened} onClose={close} onOpen={id => { setOpened(id); close(); }} />}
    {active && panel === 'folder' && selected && <FolderSheet folders={folders} onClose={close} move={name => {
      moveEntries(kind, selected, name); onSelect(null); reset(); setFolder(name.trim()); close();
    }} />}
  </div>;
}
