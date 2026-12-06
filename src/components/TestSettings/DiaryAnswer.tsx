import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AutoTextarea } from '../EditSheet/AutoTextarea';
import { Frame } from '../Frame/Frame';
import { EmojiPanel } from '../MessageInput/EmojiPanel';
import { IconEmoji, IconTestMic } from '../icons';

interface Recognition {
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

interface DiaryAnswerProps {
  id: string;
  label: string;
  descriptionId?: string;
  placeholder: string;
  value: string;
  limit: number;
  rating?: ReactNode;
  actionsFirst?: boolean;
  onChange: (value: string) => void;
}

export function DiaryAnswer({ id, label, descriptionId, placeholder, value, limit, rating, actionsFirst = false, onChange }: DiaryAnswerProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const recognition = useRef<Recognition | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const insert = (text: string, spoken = false) => {
    const area = input.current;
    if (!area || !text) return;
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
  const insertLatest = useRef(insert);
  insertLatest.current = insert;

  useEffect(() => () => {
    const session = recognition.current;
    if (!session) return;
    session.onend = session.onerror = session.onresult = null;
    session.abort();
  }, []);

  const toggleMic = () => {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const { SpeechRecognition, webkitSpeechRecognition } = window as SpeechWindow;
    const Speech = SpeechRecognition ?? webkitSpeechRecognition;
    if (!Speech) {
      setNotice('В этом браузере диктовка недоступна');
      return;
    }
    const session = new Speech();
    recognition.current = session;
    session.lang = 'ru-RU';
    session.onresult = (event) => insertLatest.current(event.results[0]?.[0]?.transcript.trim() ?? '', true);
    session.onerror = ({ error }) => {
      if (error === 'aborted') return;
      setNotice(error === 'not-allowed' ? 'Разрешите доступ к микрофону' : 'Не удалось распознать речь. Попробуйте ещё раз.');
    };
    session.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    try {
      session.start();
      setNotice('');
      setListening(true);
    } catch {
      recognition.current = null;
      setNotice('Не удалось начать диктовку');
    }
  };

  const count = (
    <span className="ts-message__count" title={rating ? `${value.length} / ${limit}` : undefined}>
      {value.length}<span className={rating ? 'tf-diary-answer__limit' : undefined}> / {limit}</span>
    </span>
  );
  return (
    <div className="tf-diary-answer">
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <AutoTextarea id={id} inputRef={input} rows={1} className="ts-message__input" value={value} maxLength={limit}
        placeholder={placeholder} aria-describedby={descriptionId} onChange={(next) => {
          setNotice('');
          onChange(next);
        }} />
      <div className="ts-message__foot tf-diary-answer__tools" data-actions-first={actionsFirst || undefined}>
        {!actionsFirst && <>{rating}{count}</>}
        <button type="button" className="ts-message__mic" aria-label={listening ? 'Остановить диктовку' : 'Надиктовать ответ'}
          aria-pressed={listening} onClick={toggleMic}>
          <IconTestMic aria-hidden="true" />
        </button>
        <button type="button" className="ts-message__mic" aria-label="Добавить эмодзи" aria-haspopup="dialog"
          aria-expanded={emojiOpen} onClick={() => {
            input.current?.blur();
            setEmojiOpen(true);
          }}>
          <IconEmoji aria-hidden="true" />
        </button>
        {actionsFirst && <>{rating}{count}</>}
      </div>
      {(listening || notice) && <p className="tf-hint tf-diary-answer__notice" role="status">{notice || 'Идёт диктовка'}</p>}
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
