import IconKeyboard from '../../assets/icons/keyboard.svg?react';
import { Exercise } from './TaskMotion';
import { RollingValue } from './RollingValue';
import { useDictation } from '../../utils/useDictation';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AutoTextarea } from '../EditSheet/AutoTextarea';
import { Frame } from '../Frame/Frame';
import { EmojiPanel } from '../MessageInput/EmojiPanel';
import { IconEmoji, IconTestMic } from '../icons';

interface DiaryAnswerProps {
  id: string;
  label: string;
  descriptionId?: string;
  placeholder: string;
  value: string;
  limit: number;
  rating?: ReactNode;
  showTools?: boolean;
  endAction?: ReactNode;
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

export function DiaryAnswer({ id, label, descriptionId, placeholder, value, limit, rating, showTools = !rating, endAction, rows = 1, readOnly = false, onChange }: DiaryAnswerProps) {
  const exercise = useContext(Exercise);
  const input = useRef<HTMLTextAreaElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const insert = (text: string, spoken = false) => {
    const area = input.current;
    if (!area || !text || readOnly) return;
    const { selectionStart: start, selectionEnd: end } = area;
    const before = area.value.slice(0, start);
    const after = area.value.slice(end);
    const fragment = spoken
      ? `${before && /\S$/.test(before) ? ' ' : ''}${text}${/^\S/.test(after) ? ' ' : ''}`
      : text;
    let remaining = limit - before.length - after.length;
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
    const shouldFocus = !emojiOpen && (!spoken || document.activeElement === area);
    onChange(before + inserted + after);
    requestAnimationFrame(() => {
      if (input.current !== area) return;
      if (shouldFocus) area.focus({ preventScroll: true });
      area.setSelectionRange(start + inserted.length, start + inserted.length);
    });
  };
  const { listening, speaking, notice, setNotice, toggleMic } = useDictation((text) => insert(text, true), readOnly);

  return (
    <div className="tf-diary-answer">
      {!showTools && exercise?.saved && <SaveTick value={value} />}
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <AutoTextarea id={id} inputRef={input} rows={rows} className="ts-message__input" value={value} maxLength={limit} readOnly={readOnly}
        placeholder={placeholder} aria-describedby={descriptionId} onChange={(next) => {
          setNotice('');
          onChange(next);
        }} />
      <div className="ts-message__foot tf-diary-answer__tools">
        {showTools ? (
          <>
            <span className="ts-message__count">{exercise ? <RollingValue value={value.length} format={String} /> : value.length} / {limit}
              {exercise?.saved && <SaveTick value={value} />}
            </span>
            {endAction}
            <div className="tf-diary-answer__actions">
              <button type="button" className="ts-message__mic" disabled={readOnly} aria-label={listening ? 'Остановить диктовку' : 'Надиктовать ответ'}
                aria-pressed={listening} onClick={() => {
                  toggleMic();
                  if (listening && exercise) input.current?.focus({ preventScroll: true });
                }}>
                {listening && exercise ? <IconKeyboard aria-hidden="true" /> : <IconTestMic aria-hidden="true" />}
              </button>
              <button type="button" className="ts-message__mic" disabled={readOnly} aria-label="Добавить эмодзи" aria-haspopup="dialog"
                aria-expanded={emojiOpen} onClick={() => {
                  input.current?.blur();
                  setEmojiOpen(true);
                }}>
                <IconEmoji aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>{rating}{endAction}</>
        )}
      </div>
      {showTools && rating && <div className="ts-message__foot tf-diary-answer__tools">{rating}</div>}
      {(listening || notice) && <p className="tf-hint tf-diary-answer__notice" role="status">
        {exercise && listening && <span className="dictation-wave" data-speaking={speaking} aria-hidden="true"><i /><i /><i /><i /><i /></span>}
        {notice || 'Идёт диктовка'}
      </p>}
      {emojiOpen && (
        <Frame title="Добавить эмодзи" hideHeading onClose={() => {
          setEmojiOpen(false);
          input.current?.focus({ preventScroll: true });
        }}>
          <div className="tf-diary-emoji-picker"><EmojiPanel onPick={insert} /></div>
        </Frame>
      )}
    </div>
  );
}
