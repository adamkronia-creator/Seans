import { useLayoutEffect, useRef, useState } from 'react';
import { useDictation } from '../../utils/useDictation';
import { Frame } from '../Frame/Frame';
import { EmojiPanel } from '../../features/emoji/EmojiPanel';
import { endOfInput } from '../Prose/ProseInput';
import { RichEditor } from '../RichEditor/RichEditor';
import { DiaryActions } from '../TestSettings/DiaryAnswer';
import { RollingValue } from '../TestSettings/RollingValue';

export function CaseText({ initial, active, onChange }: {
  initial: string;
  active: boolean;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLDivElement>(null);
  const saved = useRef<Range>();
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [emoji, setEmoji] = useState(false);
  const [count, setCount] = useState(0);
  const measure = () => setCount(Array.from(input.current?.textContent ?? '').length);
  useLayoutEffect(measure, []);

  function remember() {
    const selection = window.getSelection();
    if (selection?.rangeCount && input.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      saved.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function insert(text: string, spoken = false) {
    const field = input.current;
    if (!field || !text || !active) return;
    remember();
    const range = saved.current && field.contains(saved.current.commonAncestorContainer) ? saved.current : endOfInput(field);
    if (spoken) {
      const before = range.cloneRange();
      before.setStart(field, 0);
      const after = range.cloneRange();
      after.setEnd(field, field.childNodes.length);
      text = `${/\S$/.test(before.toString()) ? ' ' : ''}${text}${/^\S/.test(after.toString()) ? ' ' : ''}`;
    }
    // Вставку обрабатывает сам RichEditor, в том числе для отмены и повтора.
    field.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.execCommand('insertText', false, text);
    remember();
  }

  const { listening, notice, setNotice, toggleMic } = useDictation(text => insert(text, true), !active);

  return (
    <div className="case-text" onBlur={remember}>
      <RichEditor inputRef={input} initial={initial} toolbarHost={toolbar} ariaLabel="Текст" placeholder="Введите текст"
        onChange={value => {
          measure();
          setNotice('');
          onChange(value);
        }} />
      <div className="case-text__tools">
        <div ref={setToolbar} />
        <div className="ts-message__foot tf-diary-answer__tools">
          <span className="ts-message__count" aria-label={`Символов: ${count}`}>
            <RollingValue value={count} format={String} />
          </span>
          <DiaryActions readOnly={!active} listening={listening} emojiOpen={emoji} micLabel="Надиктовать текст"
            onMic={toggleMic} onEmoji={() => setEmoji(true)} />
        </div>
        {(notice || listening) && <p className="prose-help" role="status">{notice || 'Идёт диктовка'}</p>}
      </div>
      {emoji && active && (
        <Frame title="Добавить эмодзи" hideHeading onClose={() => setEmoji(false)}>
          <div className="tf-diary-emoji-picker"><EmojiPanel onPick={value => {
            setEmoji(false);
            insert(value);
          }} /></div>
        </Frame>
      )}
    </div>
  );
}
