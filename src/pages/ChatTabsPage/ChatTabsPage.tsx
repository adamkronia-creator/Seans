import { OptionSwitch, OptionTitle } from '../../components/RowIcon/OptionRow';
import Shield from '../../assets/icons/solar/shield-keyhole.svg?react';
import Smile from '../../assets/icons/solar/smile-circle.svg?react';
import Bookmark from '../../assets/icons/solar/bookmark.svg?react';
import Folder from '../../assets/icons/solar/folder-move.svg?react';
import Text from '../../assets/icons/solar/align-left.svg?react';
import Calendar from '../../assets/icons/solar/calendar-date.svg?react';
import { RowIcon } from '../../components/RowIcon/RowIcon';
import { Frame } from '../../components/Frame/Frame';
import { LineInput } from '../../components/LineInput/LineInput';
import { CLIENT_CHAT, useClientData } from '../../data/clientStore';
import { paragraphsToText } from '../../data/case';
import { parseBlocks, RichBlocks } from '../../utils/richText';
import { IconCaseEdit, IconPlus } from '../../components/icons';
import { getChat } from '../../data/chatStore';
import { useLayoutEffect, useRef, useState } from 'react';
import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import { Switch } from '../../components/Switch/Switch';
import { ALWAYS_SHOWN, NOTE_LINES, addChatTab, configureTab, tabOptions, type CaseKind, moveChatTab, setChatTabShown, useChatTabs, type SectionId } from '../../data/chatTabs';
import { goBack } from '../../router';
import { flip } from '../../utils/flip';
import { reducedMotion } from '../../utils/swipe';
import { useSwipeBack } from '../../utils/swipeBack';
import { SECTION_ICON, SECTION_LABEL } from '../ChatPage/chatSections';
import '../FolderPage/FolderPage.css';
import '../FoldersPage/FoldersPage.css';
import './ChatTabsPage.css';

export function ChatTabsPage({ chatId }: { chatId: string }) {
  const tabs = useChatTabs(chatId);
  const { order, hidden } = tabs;
  const [editing, setEditing] = useState<SectionId | 'new'>();
  const chat = getChat(chatId);
  const visible = order.filter(id => !(id === 'library' && chat?.favorites));
  const label = (id: SectionId) => tabOptions(tabs, id).name || SECTION_LABEL[tabOptions(tabs, id).kind];
  function move(id: SectionId, step: 1 | -1) {
    const other = visible[visible.indexOf(id) + step];
    if (!other) return;
    const distance = Math.abs(order.indexOf(id) - order.indexOf(other));
    for (let i = 0; i < distance; i++) moveChatTab(chatId, id, step);
  }
  const list = useRef<HTMLUListElement>(null);
  const back = () => goBack(`/chat/${chatId}`);
  useSwipeBack('.ctabs', true, back);

  // Перетаскивание за значок: строка идёт за пальцем, при пересечении середины соседа порядок меняется
  const grab = (e: React.PointerEvent<HTMLElement>, id: SectionId) => {
    const handle = e.currentTarget;
    const row = handle.closest('li') as HTMLElement | null;
    if (!row) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const top0 = row.offsetTop;
    row.classList.add('fs-row--dragging');
    row.style.transition = 'box-shadow 0.16s';
    const place = (y: number) => {
      row.style.transform = `translateY(${top0 + (y - y0) - row.offsetTop}px)`;
    };
    const rowsOf = () => Array.from(list.current?.querySelectorAll<HTMLElement>('li[data-id]') ?? []);
    const moveEv = (ev: PointerEvent) => {
      place(ev.clientY);
      const rows = rowsOf();
      const at = rows.indexOf(row);
      const h = row.offsetHeight;
      const c = row.offsetTop + (parseFloat(row.style.transform.replace(/[^-\d.]/g, '')) || 0) + h / 2;
      const n = rows[at + 1];
      const p = rows[at - 1];
      const before = new Map(rows.map((el) => [el, el.offsetTop]));
      if (n && c > n.offsetTop + h / 2) move(id, 1);
      else if (p && c < p.offsetTop + h / 2) move(id, -1);
      else return;
      place(ev.clientY);
      requestAnimationFrame(() => {
        place(ev.clientY);
        flip(rowsOf().filter((el) => el !== row), before, 'y');
      });
    };
    const done = () => {
      handle.removeEventListener('pointermove', moveEv);
      handle.removeEventListener('pointerup', done);
      handle.removeEventListener('pointercancel', done);
      row.classList.remove('fs-row--dragging');
      row.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.2s';
      row.style.transform = '';
      window.setTimeout(() => (row.style.transition = ''), 240);
    };
    handle.addEventListener('pointermove', moveEv);
    handle.addEventListener('pointerup', done);
    handle.addEventListener('pointercancel', done);
  };

  return (
    <section className="fp fs ctabs">
      <header className="nav-row fp__header">
        <button type="button" className="fp__back" aria-label="Назад" onClick={back}>
          <IconBack />
        </button>
        <div className="fp__who">
          <h1 className="fp__title">Настройки чата</h1>
          <p className="fp__subtitle">{chat?.name}</p>
        </div>
      </header>
      <div className="fp__scroll">
        <div className="fs__lead">
          <p>Настройки действуют только в этом чате. Потяните за значок слева, чтобы изменить порядок. При скрытии раздела записи сохранятся.</p>
        </div>

        <section className="fp__card" aria-label="Разделы чата">
          <h2 className="fp__heading fp__heading--pad">Разделы чата</h2>
          <ul ref={list} className="fs__list">
            {visible.map((id) => {
              const Icon = SECTION_ICON[tabOptions(tabs, id).kind];
              const shown = !hidden.includes(id);
              return (
                <li key={id} className="fs-row ctabs__row" data-id={id}>
                  <span className="fs-row__grip" role="button" aria-label={`Переставить вкладку «${label(id)}»`} tabIndex={0} onKeyDown={e => {
                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                    e.preventDefault();
                    move(id, e.key === 'ArrowUp' ? -1 : 1);
                  }} onPointerDown={(e) => grab(e, id)}>
                    <Grip />
                  </span>
                  <RowIcon className="option-icon" name={tabOptions(tabs, id).kind} value={shown}><Icon /></RowIcon>
                  <button type="button" onClick={() => setEditing(id)} aria-label={`Настроить раздел «${label(id)}»`} className={`ctabs__edit fs-row__name${shown ? '' : ' ctabs__name--off'}`}><span>{label(id)}</span><IconCaseEdit /></button>
                  <span className="ctabs__switch">
                    {id === ALWAYS_SHOWN ? <span className="ctabs__always">Всегда</span> :
                      <Switch checked={shown} onChange={next => {
                        setChatTabShown(chatId, id, next);
                        if (next) setEditing(id);
                        else if (editing === id) setEditing(undefined);
                      }} label={`Показывать вкладку «${label(id)}»`} />}
                  </span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="ctabs__add" onClick={() => setEditing('new')}><IconPlus />Добавить раздел</button>
        </section>
        {editing && <TabEditor key={editing} chatId={chatId} id={editing} onClose={() => setEditing(undefined)} />}
      </div>
    </section>
  );
}

const Grip = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5 9h14M5 15h14" />
  </svg>
);

function TabEditor({ chatId, id, onClose }: { chatId: string; id: SectionId | 'new'; onClose: () => void }) {
  const tabs = useChatTabs(chatId);
  const initial = id === 'new' ? undefined : tabOptions(tabs, id);
  const [name, setName] = useState(initial ? initial.name || SECTION_LABEL[initial.kind] : '');
  const [kind, setKind] = useState<CaseKind>('notes');
  const [dates, setDates] = useState(initial?.dates !== false);
  const [previews, setPreviews] = useState(initial?.previews !== false);
  const [icons, setIcons] = useState(initial?.icons !== false);
  const [tags, setTags] = useState(initial?.tags !== false);
  const [collections, setCollections] = useState(initial?.collections !== false);
  const [lines, setLines] = useState(initial?.lines ?? 2);
  const [privacy, setPrivacy] = useState(initial?.privacy ?? 'private');
  const [preview, setPreview] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const card = panel.current;
    const scroller = card?.closest('.fp__scroll');
    if (!card || !scroller) return;
    const offset = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTo({
      top: scroller.scrollTop + offset - parseFloat(getComputedStyle(scroller).paddingTop),
      behavior: reducedMotion() ? 'instant' : 'smooth',
    });
  }, []);
  const type = initial?.kind ?? kind;
  const title = name.trim();
  const duplicate = ['поиск', 'настройки'].includes(title.toLowerCase()) || tabs.order.some(other => {
    const option = tabOptions(tabs, other);
    return other !== id && (option.name || SECTION_LABEL[option.kind]).toLowerCase() === title.toLowerCase();
  });
  const save = () => {
    const changes = type === 'notes'
      ? { name: title, dates, icons, tags, collections, lines, privacy }
      : { name: title, dates, previews };
    if (id === 'new') addChatTab(chatId, { ...changes, kind });
    else configureTab(chatId, id, changes);
    onClose();
  };
  return <section ref={panel} className="fp__card ctabs__panel" aria-label="Настройки раздела">
    <h2 className="fp__heading">{initial ? 'Настройки раздела' : 'Настройки нового раздела'}</h2>
    {!initial && <div className="ctabs__types" role="group" aria-label="Тип раздела">
      {(['notes', 'info'] as const).map(item =>
        <button type="button" key={item} aria-pressed={kind === item} onClick={() => setKind(item)}>{SECTION_LABEL[item]}</button>)}
    </div>}
    <label className="ctabs__name">Название раздела
      <LineInput className="fp__input" value={name} onChange={e => setName(e.target.value)}
        maxLength={32} placeholder="Например, Наблюдения" />
    </label>
    {duplicate && <p className="ctabs__hint" role="alert">Это название уже занято. Выберите другое.</p>}
    {type === 'notes' && <>
      <OptionSwitch name="icons" icon={<Smile />} checked={icons} onChange={setIcons} label="Иконка" />
      {!icons && <p className="ctabs__hint">В списке останутся название и текст.{tags && ' Метки доступны в поиске и внутри записи.'}</p>}
      <OptionSwitch name="tags" icon={<Bookmark />} checked={tags} onChange={setTags} label="Метка" />
      <OptionSwitch name="folders" icon={<Folder />} checked={collections} onChange={setCollections} label="Сборник" />
    </>}
    {type === 'info' && <OptionSwitch name="previews" icon={<Text />} checked={previews} onChange={setPreviews} label="Начало текста" />}
    {(type === 'notes' || type === 'info') &&
      <OptionSwitch name="dates" icon={<Calendar />} checked={dates} onChange={setDates} label="Дата изменения" />}
    {type === 'notes' && <>
      <h3 className="option-row"><OptionTitle name="lines" icon={<Text />} label="Количество строк текста" /></h3>
      <div className="ctabs__types ctabs__lines" role="group" aria-label="Количество строк текста">
        {NOTE_LINES.map(n => <button type="button" key={n} aria-pressed={lines === n}
          onClick={() => setLines(n)}>{n === 'full' ? 'Полная запись' : n}</button>)}
      </div>
      <h3 className="option-row"><OptionTitle name="shield" icon={<Shield />} label="Приватность" /></h3>
      <div className="ctabs__types" role="group" aria-label="Приватность">
        <button type="button" aria-pressed={privacy === 'private'} onClick={() => setPrivacy('private')}>Только я</button>
        <button type="button" aria-pressed={privacy === 'shared'} onClick={() => setPrivacy('shared')}>Я и собеседник</button>
      </div>
      <p className="ctabs__hint">{privacy === 'private' ? 'Заметки видны только вам.' : 'В предпросмотре видны все записи раздела, включая старые.'} Демоверсия не отправляет записи собеседнику.</p>
      {id !== 'new' && <button className="ctabs__peer" type="button" onClick={() => setPreview(true)}>Что видит собеседник</button>}
      {preview && id !== 'new' && <PeerPreview chatId={chatId} id={id} tags={tags}
        visible={privacy === 'shared' && !tabs.hidden.includes(id)} onClose={() => setPreview(false)} />}
    </>}
    <div className="ctabs__types ctabs__actions">
      <button type="button" onClick={onClose}>Отмена</button>
      <button type="button" disabled={!title || duplicate} onClick={save}>{initial ? 'Сохранить' : 'Добавить'}</button>
    </div>
  </section>;
}

function PeerPreview({ chatId, id, visible, tags, onClose }: {
  chatId: string; id: SectionId; visible: boolean; tags: boolean; onClose: () => void;
}) {
  const { notes } = useClientData();
  const entries = visible ? notes.filter(n => (n.chatId ?? CLIENT_CHAT) === chatId && (n.tabId ?? 'notes') === id).reverse() : [];
  return <Frame title="Что видит собеседник" onClose={onClose}>
    {!entries.length && <p className="sheet__message">{visible ? 'Заметок пока нет' : 'Собеседнику этот раздел не виден.'}</p>}
    {entries.map(entry => <article className="sheet__card ctabs__preview" key={entry.id}>
      <strong>{entry.title}</strong>
      <div className="prose-flow">
        <RichBlocks blocks={parseBlocks(paragraphsToText(entry.paragraphs))} textClass="case-card__text" listClass="case-card__list" />
      </div>
      {tags && entry.tags?.map(tag => <span key={tag}>#{tag} </span>)}
    </article>)}
  </Frame>;
}
