import { ScrollHost } from '../ScrollHost/ScrollHost';
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { QuickEdit } from '../QuickEdit/QuickEdit';
import { EditSheet, type EditValues } from '../EditSheet/EditSheet';
import { ChatEmpty } from '../EmptyState/ChatEmpty';
import { IconCaseEdit } from '../icons';
import {
  blocksToText,
  paragraphsToText,
  textToBlocks,
  textToParagraphs,
  type CaseSection,
} from '../../data/case';
import type { CaseNote } from '../../data/notes';
import { toneOf } from '../../data/tones';
import { CLIENT_CHAT, updateNote, updateSection, useClientData } from '../../data/clientStore';
import { parseBlocks, RichBlocks } from '../../utils/richText';
import { useDoubleActivate } from '../../utils/useDoubleActivate';
import { useListMotion } from '../../utils/listMotion';
import { caseIcon } from './caseIcons';
import './ChatCase.css';

/** Выбор карточек: в режиме выбора они получают отметку, нажатие переключает её, а долгое нажатие выбор начинает */
export interface PickProps {
  /** Режим выбора включён */
  selecting?: boolean;
  /** Эта карточка отмечена */
  selected?: boolean;
  /** Отметить или снять отметку; вне выбора вызов начинает его с этой карточки */
  onPick?: (id: string) => void;
}

const HOLD_MS = 450;

/** Долгое нажатие (начать выбор) и короткое касание в режиме выбора (отметить): без сдвига и не по кнопкам внутри */
interface PickHandlers {
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove?: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel?: () => void;
  onClickCapture?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}

export function usePick(id: string, { selecting, onPick }: PickProps, allowButtons = false): PickHandlers {
  const hold = useRef<{ x: number; y: number; timer: number; fired: boolean } | null>(null);
  // Долгое нажатие уже начало выбор: следующий за ним «клик» не должен открывать карточку
  const swallow = useRef(false);
  const clear = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  if (!onPick) return {};
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(allowButtons ? 'a, input, textarea, select, [contenteditable=true]' : 'button, a, input, textarea, select, [contenteditable=true]')) return;
      clear();
      swallow.current = false;
      const h = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
      if (!selecting) {
        h.timer = window.setTimeout(() => {
          h.fired = true;
          swallow.current = true;
          window.getSelection()?.removeAllRanges();
          onPick(id);
        }, HOLD_MS);
      }
      hold.current = h;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) clear();
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const h = hold.current;
      if (!h) return;
      const tap = !h.fired && selecting && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 10;
      clear();
      if (tap) onPick(id);
    },
    onPointerCancel: clear,
    ...(allowButtons
      ? {
          onClickCapture: (e: React.MouseEvent) => {
            if (selecting || swallow.current) {
              e.stopPropagation();
              e.preventDefault();
              swallow.current = false;
            }
          },
        }
      : {}),
    onContextMenu: (e: React.MouseEvent) => {
      if (!(e.target as HTMLElement).closest('input, textarea, [contenteditable=true]')) e.preventDefault();
    },
  };
}

/** Кружок отметки на месте карандаша в шапке карточки */
const PickMark = () => <span className="case-card__pick" aria-hidden="true" />;

/** Текст сведений для копирования: название, затем содержимое */
export const sectionText = (s: CaseSection) =>
  [s.title, s.blocks ? blocksToText(s.blocks) : '', ...(s.rows ?? []).map((r) => `${r.label}: ${r.value}`)].filter(Boolean).join('\n');

/** Текст заметки для копирования: название, затем текст */
export const noteText = (n: CaseNote) => [n.title, paragraphsToText(n.paragraphs)].filter(Boolean).join('\n');

/** Фон шапки и цвет иконки задаются переменными: цвет можно менять в редакторе */
const toneStyle = (tone: CaseSection['tone']): CSSProperties => {
  const { bg, fg, iconFilter } = toneOf(tone);
  return { '--head-bg': bg, '--head-fg': fg, '--head-icon-filter': iconFilter } as CSSProperties;
};

function CaseCard({ section, onEdit, selecting, selected, onPick }: { section: CaseSection; onEdit: () => void } & PickProps) {
  const head = caseIcon(section.icon);
  // Двойной клик/касание: быстрая правка текста на месте; полный редактор открывает карандаш
  const [quick, setQuick] = useState(false);
  const doubleTap = useDoubleActivate(() => setQuick(true), !!section.blocks && !quick && !selecting);
  const pick = usePick(section.id, { selecting, onPick });

  return (
    <li
      id={`case-s-${section.id}`}
      className="case-card case-card--editable"
      data-row={section.id}
      data-selecting={selecting || undefined}
      data-selected={selected || undefined}
      {...doubleTap}
      {...pick}
      onPointerUp={(e) => {
        pick.onPointerUp?.(e);
        if (!selecting) doubleTap.onPointerUp(e);
      }}
    >
      <div className="case-card__head" style={toneStyle(section.tone)}>
        {head && (
          <span className="case-card__icon">
            <svg aria-hidden="true"><use href={head.href} /></svg>
          </span>
        )}
        <span className="case-card__title">{section.title}</span>
        {selecting ? (
          <PickMark />
        ) : (
          <button type="button" className="case-card__edit" aria-label={`Изменить: ${section.title}`} onClick={onEdit}>
            <IconCaseEdit />
          </button>
        )}
      </div>

      {section.rows && (
        <ul className="case-card__rows">
          {section.rows.map(({ label, value }) => (
            <CaseRow
              key={label}
              label={label}
              value={value}
              onSave={(v) =>
                updateSection(section.id, {
                  rows: section.rows!.map((r) => (r.label === label ? { ...r, value: v } : r)),
                })
              }
            />
          ))}
        </ul>
      )}

      {section.blocks && (
        <div className="case-card__body">
          <QuickEdit
            editing={quick}
            className="quick-edit-flow"
            onCancel={() => setQuick(false)}
            onCommit={(text) => {
              setQuick(false);
              if (text !== blocksToText(section.blocks!)) updateSection(section.id, { blocks: textToBlocks(text) });
            }}
          >
            <RichBlocks blocks={section.blocks} textClass="case-card__text" listClass="case-card__list" />
          </QuickEdit>
          {section.updated && (
            <p className="case-card__updated">Последнее обновление: {section.updated}</p>
          )}
        </div>
      )}
    </li>
  );
}

/** Строка «подпись — значение»: значение правится двойным кликом на месте */
function CaseRow({
  label,
  value,
  onSave,
}: {
  label: string;
  value: string;
  onSave: (v: string) => void;
}) {
  const [quick, setQuick] = useState(false);
  const doubleTap = useDoubleActivate(() => setQuick(true), !quick);
  return (
    <li className="case-row" {...doubleTap}>
      <span className="case-row__label">{label}</span>
      <QuickEdit
        editing={quick}
        as="span"
        className="case-row__value"
        onCancel={() => setQuick(false)}
        onCommit={(v) => {
          setQuick(false);
          if (v !== value) onSave(v);
        }}
      >
        {value}
      </QuickEdit>
    </li>
  );
}

function NoteCard({ note, onEdit, selecting, selected, onPick, onSource }: { onSource?: (id: string) => void; note: CaseNote; onEdit: () => void } & PickProps) {
  const head = caseIcon(note.icon);
  const [quick, setQuick] = useState(false);
  const doubleTap = useDoubleActivate(() => setQuick(true), !quick && !selecting);
  const pick = usePick(note.id, { selecting, onPick });
  return (
    <li
      id={`case-n-${note.id}`}
      className="case-card case-card--editable"
      data-row={note.id}
      data-selecting={selecting || undefined}
      data-selected={selected || undefined}
      {...doubleTap}
      {...pick}
      onPointerUp={(e) => {
        pick.onPointerUp?.(e);
        if (!selecting) doubleTap.onPointerUp(e);
      }}
    >
      <div className="case-card__head case-card__head--note" style={toneStyle(note.tone)}>
        {head && (
          <span className="case-card__icon">
            <svg aria-hidden="true"><use href={head.href} /></svg>
          </span>
        )}
        <span className="case-card__title">{note.title}</span>
        {selecting ? (
          <PickMark />
        ) : (
          <button type="button" className="case-card__edit" aria-label="Изменить заметку" onClick={onEdit}>
            <IconCaseEdit />
          </button>
        )}
      </div>
      <div className="case-card__body case-card__body--note">
        <QuickEdit
          editing={quick}
          className="quick-edit-flow"
          onCancel={() => setQuick(false)}
          onCommit={(text) => {
            setQuick(false);
            if (text !== paragraphsToText(note.paragraphs)) updateNote(note.id, { paragraphs: textToParagraphs(text) });
          }}
        >
          <RichBlocks blocks={parseBlocks(paragraphsToText(note.paragraphs))} textClass="case-card__text" listClass="case-card__list" />
          {quick && note.paragraphs.length === 0 && (
            <p className="case-card__text">
              <br />
            </p>
          )}
        </QuickEdit>
        {note.sourceMessage && onSource && !selecting && !quick && (
          <button type="button" className="case-card__source" onClick={() => onSource(note.sourceMessage!)}>К сообщению</button>
        )}
        <p className="case-card__updated">Последнее обновление: {note.updated}</p>
      </div>
    </li>
  );
}

/** Дата «дд.мм.гггг» как число для порядка; без даты — самое давнее */
const dayKey = (date?: string) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date ?? '');
  return m ? Number(m[3]) * 372 + Number(m[2]) * 31 + Number(m[1]) : 0;
};
/** Как в переписке: давние выше, свежие ниже (при одной дате порядок записи сохраняется) */
const oldestFirst = <T extends { updated?: string }>(list: T[]) => list.map((x, i) => ({ x, i })).sort((a, b) => dayKey(a.x.updated) - dayKey(b.x.updated) || a.i - b.i).map(({ x }) => x);

/** Вкладка «Заметки» в открытом чате: заметки этого чата, новые добавляются полем внизу (см. CaseComposer) */
export function ChatNotes({ chatId, selected, onPick, onSource }: { onSource?: (id: string) => void; chatId: string; selected?: string[] | null; onPick?: (id: string) => void }) {
  const { notes } = useClientData();
  // Тестовые заметки Максима не привязаны к чату, остальные — к чату, где их написали
  const mine = oldestFirst(notes.filter((note) => (note.chatId ?? CLIENT_CHAT) === chatId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const editNote = mine.find((x) => x.id === editingId);
  // Новая заметка проявляется внизу, а при смене даты правкой карточка плавно переезжает на своё место
  const cards = useRef<HTMLUListElement>(null);
  useListMotion(cards, { view: chatId });

  return (
    <ScrollHost className="chat-case" anchorEnd>
      <div className="case-page">
        {mine.length === 0 && (
          <ChatEmpty scene="note" title="Заметок пока нет" text="Запишите важную мысль или вопрос к следующей встрече." />
        )}
        <ul ref={cards} className="case-cards" hidden={mine.length === 0}>
          {mine.map((note) => (
            <NoteCard onSource={onSource} key={note.id} note={note} onEdit={() => setEditingId(note.id)} selecting={Boolean(selected)} selected={Boolean(selected?.includes(note.id))} onPick={onPick} />
          ))}
        </ul>
      </div>

      {editNote && (
        <EditSheet
          key={editNote.id}
          heading="Редактирование заметки"
          initial={{
            title: editNote.title,
            text: paragraphsToText(editNote.paragraphs),
            icon: editNote.icon,
            tone: editNote.tone,
          }}
          textPlaceholder="Введите текст"
          onClose={() => setEditingId(null)}
          onSave={(v: EditValues) => {
            updateNote(editNote.id, {
              title: v.title,
              paragraphs: textToParagraphs(v.text ?? ''),
              icon: v.icon,
              tone: v.tone,
            });
            setEditingId(null);
          }}
        />
      )}
    </ScrollHost>
  );
}

/** Вкладка «Сведения» в открытом чате: сведения о клиенте этого чата, новые добавляются полем внизу (см. CaseComposer) */
export function ChatInfo({ chatId, selected, onPick }: { chatId: string; selected?: string[] | null; onPick?: (id: string) => void }) {
  const { caseSections } = useClientData();
  const mine = oldestFirst(caseSections.filter((section) => (section.chatId ?? CLIENT_CHAT) === chatId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const editSection = mine.find((x) => x.id === editingId);
  const cards = useRef<HTMLUListElement>(null);
  useListMotion(cards, { view: chatId });

  return (
    <ScrollHost className="chat-case" anchorEnd>
      <div className="case-page">
        {mine.length === 0 && (
          <ChatEmpty scene="info" title="Сведений пока нет" text="Запишите в поле внизу то, что важно сохранить." />
        )}
        <ul ref={cards} className="case-cards" hidden={mine.length === 0}>
          {mine.map((section) => (
            <CaseCard key={section.id} section={section} onEdit={() => setEditingId(section.id)} selecting={Boolean(selected)} selected={Boolean(selected?.includes(section.id))} onPick={onPick} />
          ))}
        </ul>
      </div>

      {editSection && (
        <EditSheet
          key={editSection.id}
          heading="Редактирование сведений"
          initial={{
            title: editSection.title,
            icon: editSection.icon,
            tone: editSection.tone,
            ...(editSection.blocks ? { text: blocksToText(editSection.blocks) } : {}),
            ...(editSection.rows ? { rows: editSection.rows.map((r) => r.value) } : {}),
          }}
          rowLabels={editSection.rows?.map((r) => r.label)}
          textPlaceholder="Введите текст"
          onClose={() => setEditingId(null)}
          onSave={(v: EditValues) => {
            updateSection(editSection.id, {
              title: v.title,
              icon: v.icon,
              tone: v.tone,
              ...(v.text !== undefined ? { blocks: textToBlocks(v.text) } : {}),
              ...(v.rows && editSection.rows
                ? { rows: editSection.rows.map((r, i) => ({ ...r, value: v.rows![i] })) }
                : {}),
            });
            setEditingId(null);
          }}
        />
      )}
    </ScrollHost>
  );
}
