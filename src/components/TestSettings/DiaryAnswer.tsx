import { Button } from '../Controls/Button';
import IconKeyboard from '../../assets/icons/keyboard.svg?react';
import { Exercise } from './TaskMotion';
import { RollingValue } from './RollingValue';
import { useDictation } from '../../utils/useDictation';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { endOfInput, ProseInput, readProse } from '../Prose/ProseInput';
import { Frame } from '../Frame/Frame';
import { EmojiPanel } from '../../features/emoji/EmojiPanel';
import { IconEmoji, IconTestMic } from '../icons';

interface DiaryAnswerProps {
  id: string;
  label: string;
  descriptionId?: string;
  placeholder: string;
  value: string;
  limit: number;
  rating?: ReactNode;
  startAction?: ReactNode;
  rows?: number;
  readOnly?: boolean;
  onChange: (value: string) => void;
}

function SaveTick({ value }: { value: string }) {
  const previous = useRef(value);
  const [revision, setRevision] = useState(0);
  useLayoutEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    setRevision(v => v + 1);
  }, [value]);
  return revision === 0 ? null : <svg key={revision} aria-hidden="true" className="save-tick" viewBox="0 0 20 20">
    <path d="M3 10l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function DiaryAnswer({ id, label, descriptionId, placeholder, value, limit, rating, startAction, rows = 1, readOnly = false, onChange }: DiaryAnswerProps) {
  const exercise = useContext(Exercise);
  const input = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range>();
  const [emojiOpen, setEmojiOpen] = useState(false);
  const insert = (text: string, spoken = false) => {
    const area = input.current;
    if (!area || !text || readOnly) return;
    const selection = window.getSelection();
    const active = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
    const saved = active && area.contains(active.commonAncestorContainer) ? active : savedRange.current;
    const range = saved && area.contains(saved.commonAncestorContainer) ? saved : endOfInput(area);
    const before = range.cloneRange();
    before.setStart(area, 0);
    const after = range.cloneRange();
    after.setEnd(area, area.childNodes.length);
    const fragment = spoken
      ? `${/\S$/.test(before.toString()) ? ' ' : ''}${text}${/^\S/.test(after.toString()) ? ' ' : ''}`
      : text;
    let remaining = limit - value.length + range.toString().length;
    let inserted = '';
    for (const character of fragment) {
      if (character.length > remaining) break;
      inserted += character;
      remaining -= character.length;
    }
    if (!inserted.trim() || (!spoken && inserted !== fragment)) {
      setNotice('Достигнут лимит символов');
      return;
    }
    setNotice('');
    range.deleteContents();
    const node = document.createTextNode(inserted);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    savedRange.current = range;
    onChange(readProse(area));
    if (document.activeElement === area) {
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };
  const { listening, speaking, notice, setNotice, toggleMic } = useDictation((text) => insert(text, true), readOnly);

  return (
    <div className="tf-diary-answer">
      <ProseInput id={id} aria-label={label}
        onBlur={() => {
          const selection = window.getSelection();
          if (selection?.rangeCount && input.current?.contains(selection.anchorNode)) {
            savedRange.current = selection.getRangeAt(0).cloneRange();
          }
        }} inputRef={input} rows={rows} className="ts-message__input" value={value} maxLength={limit} readOnly={readOnly}
        placeholder={placeholder} aria-describedby={descriptionId} onChange={(next) => {
          setNotice('');
          onChange(next);
        }} />
      <div className="ts-message__foot tf-diary-answer__tools">
        {startAction}
        <span className="ts-message__count">{exercise ? <RollingValue value={value.length} format={String} /> : value.length} / {limit}
          {exercise?.saved && <SaveTick value={value} />}
        </span>
        <DiaryActions listening={listening} readOnly={readOnly} emojiOpen={emojiOpen}
          onMic={() => {
            toggleMic();
            if (listening && exercise) input.current?.focus({ preventScroll: true });
          }}
          onEmoji={() => {
            input.current?.blur();
            setEmojiOpen(true);
          }} />
      </div>
      {rating && <div className="ts-message__foot tf-diary-answer__tools">{rating}</div>}
      {(listening || notice) && <p className="tf-hint tf-diary-answer__notice" role="status">
        {exercise && listening && <span className="dictation-wave" data-speaking={speaking} aria-hidden="true"><i /><i /><i /><i /><i /></span>}
        {notice || 'Идёт диктовка'}
      </p>}
      {emojiOpen && (
        <Frame title="Добавить эмодзи" hideHeading onClose={() => {
          setEmojiOpen(false);
          input.current?.focus({ preventScroll: true });
          const saved = savedRange.current;
          if (saved && input.current?.contains(saved.commonAncestorContainer)) {
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(saved);
          }
        }}>
          <div className="tf-diary-emoji-picker"><EmojiPanel onPick={insert} /></div>
        </Frame>
      )}
    </div>
  );
}

export function DiaryActions({ listening, readOnly, emojiOpen, onMic, onEmoji, micLabel = 'Надиктовать ответ' }: {
  listening: boolean;
  readOnly: boolean;
  emojiOpen: boolean;
  onMic: () => void;
  onEmoji: () => void;
  micLabel?: string;
}) {
  const exercise = useContext(Exercise);
  return (
    <div className="tf-diary-answer__actions">
      <Button className="ts-message__mic" disabled={readOnly} aria-label={listening ? 'Остановить диктовку' : micLabel}
        aria-pressed={listening} onClick={onMic}>
        {listening && exercise ? <IconKeyboard aria-hidden="true" /> : <IconTestMic aria-hidden="true" />}
      </Button>
      <Button className="ts-message__mic" disabled={readOnly} aria-label="Добавить эмодзи" aria-haspopup="dialog"
        aria-expanded={emojiOpen} onClick={onEmoji}>
        <IconEmoji aria-hidden="true" />
      </Button>
    </div>
  );
}
