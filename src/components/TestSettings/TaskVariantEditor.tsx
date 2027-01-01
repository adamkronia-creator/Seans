import { Button } from '../Controls/Button';
import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent, type MouseEvent } from 'react';
import { richParagraphs, syncParagraphStart } from '../../utils/paragraphs';
import { readProse } from '../Prose/ProseInput';
import { plainText } from '../../utils/plainText';
import { taskProse, typo } from '../../utils/typography';
import { Collapse } from '../Collapse/Collapse';
import { Switch } from '../Switch/Switch';
import type { PanelTextEditor } from './FormPanel';
import type { RenderTaskPanel } from './TaskForm';
import IconClose from '../../assets/icons/solar/close.svg?react';
import IconCheck from '../../assets/icons/solar/check.svg?react';
import './TaskVariantEditor.css';

export interface VariantEditorField {
  key: string;
  label: string;
  value: string;
}

const editable = { ...plainText, spellCheck: false, autoCorrect: 'off', contentEditable: 'plaintext-only', suppressContentEditableWarning: true, role: 'textbox', 'aria-multiline': true } as const;
const plain = (value: string) => value.replace(/\u00a0/g, ' ').replace(/\u2060/g, '').trim();
const line = (node: HTMLElement) => plain(node.innerText.replace(/\s*\n\s*/g, ' '));
const readParagraphs = (node: HTMLElement) => plain(readProse(node).replace(/\n/g, '\n\n'));

function focusExample(event: MouseEvent<HTMLElement>) {
  const field = event.currentTarget;
  if (event.button === 0 && document.activeElement !== field) {
    // У длинного примера фокусируем поле без прокрутки к его началу.
    // Обычное действие нажатия ставит курсор под пальцем.
    field.focus({ preventScroll: true });
  }
}

// Обычный contenteditable создаёт новый элемент абзаца. В режиме plaintext-only
// Chromium вставляет простой перенос внутри текущего абзаца.
const prose = {
  ...editable,
  contentEditable: true,
  onPaste(event: ClipboardEvent<HTMLElement>) {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  },
  onBeforeInput(event: FormEvent<HTMLElement>) {
    if ((event.nativeEvent as InputEvent).inputType?.startsWith('format')) event.preventDefault();
  },
} as const;

export function TaskVariantEditor({ title, fields, onSave, onClose, renderPanel, motionId, isNew, repeatAnswers }: {
  motionId: string;
  isNew: boolean;
  title: string;
  fields: VariantEditorField[];
  repeatAnswers?: boolean;
  onSave: (values: Record<string, string>, repeatAnswers?: boolean) => boolean;
  onClose: () => void;
  renderPanel: RenderTaskPanel;
}) {
  const [initial] = useState(() => Object.fromEntries(fields.map(({ key, value }) => [key, value])));
  const [error, setError] = useState('');
  const [closing, setClosing] = useState<{ exampleOpen: boolean; renderPanel: RenderTaskPanel }>();
  const [repeat, setRepeat] = useState(repeatAnswers);
  const titleRef = useRef<HTMLSpanElement>(null);
  const descriptionRef = useRef<HTMLDivElement>(null);
  const exampleRef = useRef<HTMLElement | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const changed = useRef(new Set<string>());

  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: !isNew });
    // Фокусируем только при открытии блока, в том числе при добавлении нового.
  }, []);

  useEffect(() => {
    if (!closing) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      const slots = formRef.current?.querySelectorAll('.task-variant__example-slot, .task-variant__answers-slot') ?? [];
      const animations = Array.from(slots).flatMap((slot) => {
        void slot.getBoundingClientRect();
        return slot.getAnimations();
      });
      void Promise.allSettled(animations.map(({ finished }) => finished)).then(() => { if (active) onClose(); });
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [closing, onClose]);

  function close(example: string) {
    if (closing) return;
    if (example && repeatAnswers === undefined) onClose();
    // Сохраняем прежний вид панели до конца анимации, даже если изменился тип поля ответа.
    else setClosing({ exampleOpen: Boolean(example), renderPanel });
  }

  function edit(key: string) {
    changed.current.add(key);
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (closing) return;
    const values = { ...initial };
    if (changed.current.has('title') && titleRef.current) values.title = line(titleRef.current);
    if (changed.current.has('description') && descriptionRef.current) values.description = readParagraphs(descriptionRef.current);
    if (changed.current.has('example') && exampleRef.current) values.example = readParagraphs(exampleRef.current);
    for (const field of formRef.current?.querySelectorAll<HTMLElement>('[data-scale-end]') ?? []) {
      if (field.dataset.scaleEnd && changed.current.has(field.dataset.scaleEnd)) {
        values[field.dataset.scaleEnd] = line(field);
      }
    }
    if (!values.title) setError('Введите название блока');
    else if (onSave(values, repeat)) close(values.example);
    else setError('Не удалось сохранить изменения');
  }

  const textEditor: PanelTextEditor = {
    title: (
      <span {...editable} ref={titleRef} className="task-variant__title-input" aria-multiline={false}
        aria-label="Название блока" data-placeholder="Название блока" onInput={() => edit('title')}>
        {typo(initial.title)}
      </span>
    ),
    description: (
      <div {...prose} className="tf-hint task-variant__description-edit" ref={descriptionRef}
        aria-label="Описание" data-placeholder="Описание" onInput={() => edit('description')}>
        {richParagraphs(initial.description).map((text, index) => <p key={index}>{text ? taskProse(text) : <br />}</p>)}
      </div>
    ),
    example: (callout) => (
      <Collapse open={closing?.exampleOpen ?? true} className={`task-variant__example-slot${initial.example ? '' : ' task-variant__example-slot--new'}`}>
        <div className="tf-entry-panel__example">
          {!callout && <strong className="task-variant__example-prefix">Пример:</strong>}
          <div {...prose} className="task-variant__example-edit" ref={(element) => { exampleRef.current = element; }}
            aria-label="Пример" data-placeholder="Добавить пример" onMouseDown={focusExample} onInput={e => { syncParagraphStart(e.currentTarget); edit('example'); }}>
            {richParagraphs(initial.example).map((text, index) => <p key={index}>{text ? taskProse(text) : <br />}</p>)}
          </div>
        </div>
      </Collapse>
    ),
    fields: (
      <>
        {fields.filter(({ key }) => key === 'low' || key === 'high').map(({ key, label }) => (
          <div className="task-variant__scale-field" key={key}>
            <span>{label}</span>
            <span {...editable} aria-multiline={false} aria-label={label} data-scale-end={key}
              onInput={() => edit(key)}>{initial[key]}</span>
          </div>
        ))}
        {repeatAnswers !== undefined && (
          <Collapse open={!closing} className="task-variant__answers-slot">
            <div className="task-variant__answers">
              <span>Несколько вариантов ответа</span>
              <Switch checked={Boolean(repeat)} label="Несколько вариантов ответа" disabled={Boolean(closing)} onChange={setRepeat} />
            </div>
          </Collapse>
        )}
        {error && <p className="tf-hint" role="alert">{error}</p>}
      </>
    ),
  };
  const action = (
    <div className="task-variant__controls" style={{ '--variant-control-count': 2 } as React.CSSProperties}>
      <div className="task-variant__control-layer task-variant__control-layer--visible">
        <Button disabled={Boolean(closing)} className="composer__emoji" aria-label="Отменить правку блока" onClick={() => close(initial.example)}><IconClose aria-hidden="true" /></Button>
        <Button type="submit" disabled={Boolean(closing)} className="composer__emoji task-variant__save" aria-label="Сохранить блок"><IconCheck aria-hidden="true" /></Button>
      </div>
    </div>
  );
  return (
    <form ref={formRef} data-variant-block={motionId} className="task-variant__block task-variant__editing" aria-label={title} onSubmit={save} onKeyDown={(event) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); close(initial.example); }
      if (event.target === descriptionRef.current || event.target === exampleRef.current) {
        if ((event.ctrlKey || event.metaKey) && /^[biu]$/i.test(event.key)) event.preventDefault();
      }
      if (event.key === 'Enter' && (event.target as HTMLElement).getAttribute('aria-multiline') === 'false') {
        event.preventDefault();
        event.currentTarget.requestSubmit();
      }
    }}>
      {(closing?.renderPanel ?? renderPanel)(action, textEditor)}
    </form>
  );
}
