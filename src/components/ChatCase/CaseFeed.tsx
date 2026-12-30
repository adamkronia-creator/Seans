import { useEffect, useMemo, useRef, useState } from 'react';
import { blocksToText, paragraphsToText, textToBlocks, textToParagraphs, type CaseSection } from '../../data/case';
import type { CaseNote } from '../../data/notes';
import { addNote, addSection, CLIENT_CHAT, moveEntries, setEntryPin, updateNote, updateSection, useClientData } from '../../data/clientStore';
import { configureTab, tabOptions, useChatTabs, type CaseKind, type SectionId, type SortMode, type TabOptions } from '../../data/chatTabs';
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
import Sort from '../../assets/icons/solar/sort-vertical.svg?react';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import { oldestFirst, usePick } from './ChatCase';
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
    if (Array.isArray(value?.tags) && (!value.rows || Array.isArray(value.rows))) return value;
  } catch { /* Нет сохранённых полей. */ }
  return {};
}
const sorts: Record<SortMode, string> = {
  recent: 'Сначала новые', oldest: 'Сначала старые', title: 'По названию', original: 'По порядку добавления',
};
const fold = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const body = (entry: Entry) => 'paragraphs' in entry ? paragraphsToText(entry.paragraphs) : blocksToText(entry.blocks ?? []);
const fields = (entry: Entry) => 'rows' in entry ? entry.rows ?? [] : [];
const summary = (entry: Entry) => [...fields(entry).map(r => r.label + ' — ' + r.value), body(entry)]
  .filter(Boolean).join(' · ').replace(/(\*\*|__|~~)/g, '').replace(/\s+/g, ' ');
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
  const preview = options.previews !== false && summary(entry);
  return <li>
    <button type="button" className="cf-row" data-pinned={entry.pinned || undefined}
      aria-pressed={checked} {...pick} onClick={() => selected ? onPick(entry.id) : open()}>
      {selected ? <span className="cf-check">{checked && <IconTickSingle />}</span> : <Badge entry={entry} />}
      <span className="cf-copy">
        {entry.pinned && <span className="cf-pin"><Pin />Закреплено</span>}
        <span className="cf-line">
          <strong>{entry.title}</strong>
          {options.dates !== false && entry.updated && <span className="cf-date">{shortDate(entry.updated)}</span>}
        </span>
        {preview && <span className="cf-preview">{preview}</span>}
        {!!entry.tags?.length && <span className="cf-tags">{entry.tags.map(tag => '#' + tag).join('   ')}</span>}
      </span>
    </button>
  </li>;
}

function Contents({ entries, current, onOpen, onClose }: {
  entries: Entry[]; current?: string; onOpen: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const results = entries.map((entry, i) => ({ entry, i })).filter(({ entry }) => fold(entry.title).includes(fold(query.trim())));
  return <Frame title="Оглавление" onClose={onClose} className="cf-contents">
    <SearchField inline value={query} onChange={setQuery} placeholder="Поиск по заголовкам" />
    {!results.length && <p className="cf-empty">Ничего не найдено</p>}
    <div className="sheet__card">
      {results.map(({ entry, i }) => <button type="button" key={entry.id}
        className="cf-option" aria-current={entry.id === current} onClick={() => onOpen(entry.id)}>
        <span>{String(i + 1).padStart(2, '0')}</span>{entry.title}
        {entry.id === current && <IconTickSingle />}
      </button>)}
    </div>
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
  const sort = options.sort ?? (note ? 'recent' : 'original');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [folder, setFolder] = useState('');
  const [opened, setOpened] = useState<string>();
  const [panel, setPanel] = useState<'new' | 'edit' | 'contents' | 'sort' | 'folder'>();
  const close = () => setPanel(undefined);
  const draft = `case:${tabId}:${chatId}`;
  const list = useRef<HTMLDivElement>(null);
  const entries = useMemo(() => {
    const source: Entry[] = note ? notes : caseSections;
    const mine = source.filter(e => (e.chatId ?? CLIENT_CHAT) === chatId && (e.tabId ?? kind) === tabId);
    let sorted = mine;
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    if (sort === 'recent' || sort === 'oldest') sorted = oldestFirst(mine);
    if (sort === 'recent') sorted.reverse();
    return sorted.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }, [notes, caseSections, chatId, tabId, kind, note, sort]);
  const topics = useMemo(() => [...new Map(entries.flatMap(e => e.tags ?? []).map(t => [fold(t), t])).values()]
    .sort((a, b) => a.localeCompare(b, 'ru')), [entries]);
  const folders = useMemo(() => [...new Set(entries.flatMap(e => e.folder ? [e.folder] : []))].sort(), [entries]);
  const current = entries.find(e => e.id === opened);
  const editing = panel === 'edit' ? current : undefined;
  const needle = fold(query.trim());
  const shown = entries.filter(e => (!folder || folder === e.folder) && (!topic || e.tags?.some(t => fold(t) === fold(topic)))
    && (!needle || fold([e.title, summary(e), e.folder, ...(e.tags ?? []).map(t => '#' + t)].join(' ')).includes(needle)));
  const reset = () => { setQuery(''); setTopic(''); setFolder(''); };
  const toList = () => setOpened(undefined);
  const reading = !!current && active;
  useBackHandler(reading, toList);
  useEffect(() => reading ? guardBack(() => setOpened(undefined)) : undefined, [reading]);
  useEffect(() => {
    if (!active) setPanel(undefined);
  }, [active]);
  useEffect(() => {
    if (topic && !topics.some(t => fold(t) === fold(topic))) setTopic('');
    if (folder && !folders.includes(folder)) setFolder('');
  }, [topic, folder, topics, folders]);

  const save = ({ title = '', text = '', tags, icon, tone, rows }: EditValues) => {
    const meta = { title, tags, icon: icon ?? null, tone: tone ?? null };
    if (editing) {
      if (note) updateNote(editing.id, { ...meta, paragraphs: textToParagraphs(text) });
      else updateSection(editing.id, { ...meta, rows, blocks: textToBlocks(text) });
    } else {
      const input = { ...meta, text, rows, tabId, folder: folder || undefined };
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
  const allPicked = shown.length > 0 && shown.every(e => selected?.includes(e.id));
  const placeholder = note ? 'Поиск по заметкам' : 'Поиск по сведениям';

  return <div className="cf" data-kind={kind}>
    {caseSaveError && <p className="cf-error" role="alert">Записи доступны до перезагрузки. Скопируйте изменения перед выходом.</p>}
    <div ref={list} className="cf-scroll" hidden={!!current}>
      {!!entries.length && <>
        {!selected && <>
          <SearchField inline value={query} onChange={setQuery} placeholder={placeholder} />
          {!!topics.length && <div className="cf-chips" data-hscroll="">
            <button type="button" aria-pressed={!topic} onClick={() => setTopic('')}>Все</button>
            {topics.map(t => <button key={t} type="button" aria-pressed={fold(topic) === fold(t)} onClick={() => setTopic(fold(t) === fold(topic) ? '' : t)}>{t}</button>)}
          </div>}
          {!!folders.length && <div className="cf-chips" data-hscroll="">
            <button type="button" aria-pressed={!folder} onClick={() => setFolder('')}>Все папки</button>
            {folders.map(f => <button key={f} type="button" aria-pressed={f === folder} onClick={() => setFolder(folder === f ? '' : f)}><Folder />{f}</button>)}
          </div>}
        </>}
        <div className="cf-tools">
          {selected ? <>
            <span>В списке · {shown.length}</span>
            <button type="button" onClick={() => onSelect(allPicked ? null : shown.map(e => e.id))}>{allPicked ? 'Снять выбор' : 'Выбрать всё'}</button>
          </> : <>
            <button type="button" aria-label="Сортировка" onClick={() => setPanel('sort')}><Sort />{sorts[sort]}</button>
            <button type="button" disabled={!shown.length} onClick={() => onSelect([])}>Выбрать</button>
          </>}
        </div>
      </>}
      {shown.length ? <ul className="cf-list">{shown.map(entry => <EntryRow key={entry.id} entry={entry}
        options={options} selected={selected} onPick={onPick} open={() => setOpened(entry.id)} />)}</ul> :
        <div className="cf-empty"><List />
          <strong>{entries.length ? 'Ничего не найдено' : note ? 'Заметок пока нет' : 'Сведений пока нет'}</strong>
          {entries.length ? <button type="button" onClick={reset}>Сбросить фильтры</button> : 'Добавьте первую запись кнопкой внизу.'}
        </div>}
    </div>

    {current && <article className="cf-scroll cf-reader" key={current.id}>
      <div className="cf-tools">
        <button type="button" onClick={toList}><List />К списку</button>
        <button type="button" aria-pressed={!!current.pinned} onClick={() => { setEntryPin(kind, current.id); if (list.current) list.current.scrollTop = 0; }}><Pin />{current.pinned ? 'Открепить' : 'Закрепить'}</button>
      </div>
      <div className="cf-heading"><Badge entry={current} /><h2>{current.title}</h2></div>
      {current.updated && options.dates !== false && <p className="cf-date">Обновлено {current.updated}</p>}
      <div className="cf-chips" data-hscroll="">
        {current.folder && <button type="button" onClick={() => { reset(); setFolder(current.folder!); toList(); }}><Folder />{current.folder}</button>}
        {current.tags?.map(t => <button type="button" key={t} onClick={() => { reset(); setTopic(t); toList(); }}>#{t}</button>)}
      </div>
      {!!fields(current).length && <dl>{fields(current).map((field, i) =>
        <div key={i}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
      <div className="prose-flow"><RichBlocks blocks={parseBlocks(body(current))} textClass="case-card__text" listClass="case-card__list" /></div>
      {current.sourceMessage && <button type="button" className="cf-link" onClick={() => onSource(current.sourceMessage!)}>К сообщению</button>}
    </article>}

    <div className="cf-dock">
      {selected ? <>
        <button type="button" disabled={!selected.length} onClick={onCopy}><IconCopy />Копировать</button>
        <button type="button" disabled={!selected.length} onClick={() => setPanel('folder')}><Folder />В папку</button>
        <button type="button" disabled={!selected.length} className="cf-danger" onClick={onDelete}><IconTrash />Удалить</button>
      </> : <>
        {!!entries.length && <button type="button" onClick={() => setPanel('contents')}><List />Оглавление</button>}
        <button type="button" className="cf-primary" onClick={() => setPanel(current ? 'edit' : 'new')}>
          {current ? <><IconCaseEdit />Изменить</> : <><IconPlus />{getDraft(draft + ':title') || getDraft(draft) || getDraft(draft + ':meta') ? 'Продолжить' : note ? 'Новая заметка' : 'Добавить сведения'}</>}
        </button>
      </>}
    </div>
    {active && (panel === 'new' || editing) && <EditSheet heading={editing ? 'Редактирование' : note ? 'Новая заметка' : 'Новые сведения'}
      draft={editing ? undefined : draft} suggestions={topics} initial={{
        title: editing?.title ?? getDraft(draft + ':title'), text: editing ? body(editing) : getDraft(draft),
        icon: editing ? editing.icon : note ? 'notebook' : 'info', tone: editing ? editing.tone : note ? 'mix-orchid' : 'blue',
        tags: editing?.tags ?? (topic && !editing ? [topic] : []), rows: note ? undefined : editing ? fields(editing) : [],
        ...(!editing && draftMeta(draft)),
      }} onClose={close} onSave={save} />}
    {active && panel === 'contents' && <Contents entries={entries} current={opened} onClose={close} onOpen={id => { setOpened(id); close(); }} />}
    {active && panel === 'sort' && <Frame title="Сортировка" onClose={close}>
      <div className="sheet__card">{(Object.keys(sorts) as SortMode[]).map(mode =>
        <button type="button" className="cf-option" key={mode} aria-pressed={sort === mode}
          onClick={() => { configureTab(chatId, tabId, { sort: mode }); close(); }}>
          {sorts[mode]}{sort === mode && <IconTickSingle />}
        </button>)}</div>
    </Frame>}
    {active && panel === 'folder' && selected && <FolderSheet folders={folders} onClose={close} move={name => {
      moveEntries(kind, selected, name); onSelect(null); reset(); setFolder(name.trim()); close();
    }} />}
  </div>;
}
