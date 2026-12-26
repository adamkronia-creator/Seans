import { useLayoutEffect, useRef, useState } from 'react';
import { blocksToText, paragraphsToText, textToBlocks, textToParagraphs, type CaseSection } from '../../data/case';
import type { CaseNote } from '../../data/notes';
import { addNote, addSection, CLIENT_CHAT, updateNote, updateSection, useClientData } from '../../data/clientStore';
import { getDraft, saveDraft } from '../../data/chatSession';
import { parseBlocks, RichBlocks } from '../../utils/richText';
import { useListMotion } from '../../utils/listMotion';
import { useDoubleActivate } from '../../utils/useDoubleActivate';
import { plainText } from '../../utils/plainText';
import { reducedMotion } from '../../utils/swipe';
import { ScrollHost } from '../ScrollHost/ScrollHost';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import { AutoTextarea } from '../EditSheet/AutoTextarea';
import { FormPanel } from '../TestSettings/FormPanel';
import { IconCaseEdit, IconPlus } from '../icons';
import IconClose from '../../assets/icons/solar/close.svg?react';
import IconCheck from '../../assets/icons/solar/check.svg?react';
import { oldestFirst, usePick } from './ChatCase';
import { CaseText } from './CaseText';
import './CaseFeed.css';

interface FeedProps {
  kind: 'notes' | 'info';
  chatId: string;
  active: boolean;
  selected: string[] | null;
  onPick: (id: string) => void;
  onSource: (id: string) => void;
}

type Entry = CaseNote | CaseSection;

export function CaseFeed(props: FeedProps) {
  const { kind, chatId, selected } = props;
  const { notes, caseSections } = useClientData();
  const isNote = kind === 'notes';
  const entries: Entry[] = isNote ? notes : caseSections;
  const mine = oldestFirst(entries.filter(item => (item.chatId ?? CLIENT_CHAT) === chatId));
  const [creating, setCreating] = useState(false);
  const cards = useRef<HTMLUListElement>(null);
  useListMotion(cards, { view: chatId });
  const draft = `case:${kind}:${chatId}`;
  const label = isNote ? 'Напишите заметку' : 'Добавьте сведения';

  return (
    <>
      <ScrollHost className="chat-case case-feed" anchorEnd>
        <div className="case-page">
          {!mine.length && !creating && <ChatEmpty scene={isNote ? 'note' : 'info'}
            title={isNote ? 'Заметок пока нет' : 'Сведений пока нет'} text="Добавьте первую запись с помощью кнопки внизу." />}
          <ul ref={cards} className="case-cards" hidden={!mine.length && !creating}>
            {mine.map(item => <Panel key={item.id} {...props} item={item} />)}
            {creating && <Panel key="new" {...props} draft={draft} onClose={() => setCreating(false)} />}
          </ul>
        </div>
      </ScrollHost>
      {!creating && !selected && <div className="composer-wrap">
        <button type="button" className="composer case-add" onClick={() => setCreating(true)}>
          <IconPlus aria-hidden="true" />{getDraft(draft + ':title') || getDraft(draft) ? 'Продолжить запись' : label}
        </button>
      </div>}
    </>
  );
}

function Panel({ item, kind, active, selected, onPick, onSource, chatId, draft, onClose }: FeedProps & {
  item?: Entry;
  draft?: string;
  onClose?: () => void;
}) {
  const note = kind === 'notes';
  const id = item?.id ?? 'new';
  const rows = item && 'rows' in item ? item.rows : undefined;
  const body = item && 'paragraphs' in item ? paragraphsToText(item.paragraphs)
    : item && 'blocks' in item && item.blocks ? blocksToText(item.blocks) : '';
  const [editing, setEditing] = useState(!item);
  const [title, setTitle] = useState(() => draft ? getDraft(draft + ':title') : '');
  const [text, setText] = useState(() => draft ? getDraft(draft) : '');
  const [values, setValues] = useState<string[]>([]);
  const heading = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLLIElement>(null);
  const previousHeight = useRef<number>();
  const start = () => {
    previousHeight.current = panel.current?.offsetHeight;
    setTitle(item?.title ?? '');
    setText(body);
    setValues(rows?.map(row => row.value) ?? []);
    setEditing(true);
  };
  const pick = usePick(id, { selecting: !!selected, onPick: editing ? undefined : onPick });
  const double = useDoubleActivate(start, !editing && !selected);

  useLayoutEffect(() => {
    const card = panel.current?.firstElementChild;
    const from = previousHeight.current;
    previousHeight.current = undefined;
    if (card && from && !reducedMotion()) {
      card.getAnimations().filter(animation => animation.id === 'case-height').forEach(animation => animation.cancel());
      const to = card.getBoundingClientRect().height;
      card.animate([{ height: from + 'px' }, { height: to + 'px' }], {
        id: 'case-height', duration: 230, easing: 'cubic-bezier(.25,.8,.25,1)',
      });
    }
    if (!editing) return;
    const field = heading.current;
    field?.focus({ preventScroll: true });
    if (!item) {
      const feed = field?.closest('.case-feed');
      feed?.scrollTo({ top: feed.scrollHeight, behavior: reducedMotion() ? 'instant' : 'smooth' });
    }
  }, [editing, item]);

  function finish(save: boolean) {
    if (save) {
      const name = title.trim();
      if (!name) return heading.current?.focus();
      if (!item) {
        if (note) addNote(chatId, { title: name, text });
        else addSection(chatId, { title: name, text });
      } else if (rows) {
        updateSection(id, { title: name, rows: rows.map((row, i) => ({ ...row, value: values[i].trim() })) });
      } else if (note) {
        updateNote(id, { title: name, paragraphs: textToParagraphs(text) });
      } else {
        updateSection(id, { title: name, blocks: textToBlocks(text) });
      }
    }
    if (draft) {
      saveDraft(draft, '');
      saveDraft(draft + ':title', '');
    }
    previousHeight.current = panel.current?.offsetHeight;
    setEditing(false);
    onClose?.();
  }

  const action = editing ? (
    <div className="case-panel__actions">
      <button type="button" className="composer__emoji" aria-label="Отменить правку" onClick={() => finish(false)}><IconClose /></button>
      <button type="button" className="composer__emoji" aria-label="Сохранить" disabled={!title.trim()} onClick={() => finish(true)}><IconCheck /></button>
    </div>
  ) : selected ? <span className="case-card__pick" aria-hidden="true" /> : (
    <button type="button" className="case-card__edit" aria-label={note ? 'Изменить заметку' : `Изменить: ${item?.title}`} onClick={start}>
      <IconCaseEdit />
    </button>
  );

  return (
    <li ref={panel} id={item ? `case-${note ? 'n' : 's'}-${id}` : undefined} data-row={id}
      className="case-card case-card--editable case-panel" data-editing={editing || undefined}
      data-selecting={!!selected || undefined} data-selected={selected?.includes(id) || undefined}
      {...pick} onPointerUp={event => { pick.onPointerUp?.(event); double.onPointerUp(event); }}
      onKeyDown={event => {
        if (!editing || event.nativeEvent.isComposing || !event.currentTarget.contains(event.target as Node)) return;
        if (event.key === 'Escape') { event.preventDefault(); finish(false); }
        if (event.key === 'Enter' && event.target === heading.current) {
          event.preventDefault();
          event.currentTarget.querySelector<HTMLElement>('.rich-editor, .case-row textarea')?.focus();
        }
      }}>
      <FormPanel diary title={editing ? (
        <AutoTextarea {...plainText} inputRef={heading} rows={1} placeholder="Название" aria-label="Название" value={title}
          onChange={value => {
            const next = value.replace(/[\r\n]+/g, ' ');
            setTitle(next);
            if (draft) saveDraft(draft + ':title', next);
          }} />
      ) : <span>{item?.title}</span>} action={action}>
        {() => <>
          {rows ? (
            <ul className="case-card__rows">
              {rows.map(({ label, value }, i) => (
                <li className="case-row" key={label}>
                  <span className="case-row__label">{label}</span>
                  {editing ? <AutoTextarea {...plainText} className="case-row__value" rows={1} aria-label={label}
                    value={values[i]} onChange={next => setValues(old => old.map((v, j) => i === j ? next : v))} />
                    : <span className="case-row__value">{value}</span>}
                </li>
              ))}
            </ul>
          ) : editing ? (
            <CaseText initial={text} active={active} onChange={next => {
              setText(next);
              if (draft) saveDraft(draft, next);
            }} />
          ) : body && (
            <div className="prose-flow">
              <RichBlocks blocks={parseBlocks(body)} textClass="case-card__text" listClass="case-card__list" />
            </div>
          )}
          {item && 'sourceMessage' in item && item.sourceMessage && !editing && !selected && (
            <button type="button" className="case-card__source" onClick={() => onSource(item.sourceMessage!)}>К сообщению</button>
          )}
          {item?.updated && <p className="case-card__updated">Последнее обновление: {item.updated}</p>}
        </>}
      </FormPanel>
    </li>
  );
}
