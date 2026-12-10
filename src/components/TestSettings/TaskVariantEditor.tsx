import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { plainText } from '../../utils/plainText';
import { domToText } from '../../utils/richText';
import { taskProse, typo } from '../../utils/typography';
import { FormPanel, type PanelTextEditor } from './FormPanel';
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
const paragraphs = (value: string) => value ? value.split(/\n\s*\n/) : [];
const plain = (value: string) => value.replace(/\u00a0/g, ' ').replace(/\u2060/g, '').trim();

export function TaskVariantEditor({ title, fields, onSave, onClose, renderPanel }: {
  title: string;
  fields: VariantEditorField[];
  onSave: (values: Record<string, string>) => boolean;
  onClose: () => void;
  renderPanel?: RenderTaskPanel;
}) {
  const [initial] = useState(() => Object.fromEntries(fields.map(({ key, value }) => [key, value])));
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLSpanElement>(null);
  const descriptionRef = useRef<HTMLDivElement>(null);
  const exampleRef = useRef<HTMLElement | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const changed = useRef(new Set<string>());

  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: Boolean(renderPanel) });
    // Фокусируем только при открытии блока, в том числе при добавлении нового.
  }, []);

  function edit(key: string) {
    changed.current.add(key);
    setError('');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { ...initial };
    if (changed.current.has('title') && titleRef.current) values.title = plain(domToText(titleRef.current, ' ').replace(/\n+/g, ' '));
    if (changed.current.has('description') && descriptionRef.current) values.description = plain(domToText(descriptionRef.current));
    if (changed.current.has('example') && exampleRef.current) values.example = plain(domToText(exampleRef.current, '\n'));
    for (const field of formRef.current?.querySelectorAll<HTMLElement>('[data-scale-end]') ?? []) {
      if (field.dataset.scaleEnd && changed.current.has(field.dataset.scaleEnd)) {
        values[field.dataset.scaleEnd] = plain(domToText(field, ' ').replace(/\n+/g, ' '));
      }
    }
    if (!values.title) setError('Введите название блока');
    else if (onSave(values)) onClose();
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
      <div {...editable} className="tf-hint task-variant__description-edit" ref={descriptionRef}
        aria-label="Описание" data-placeholder="Описание" onInput={() => edit('description')}>
        {paragraphs(initial.description).map((text, index) => <p key={index}>{taskProse(text)}</p>)}
      </div>
    ),
    example: (callout) => callout ? (
      <div {...editable} className="tf-entry-panel__example" ref={(element) => { exampleRef.current = element; }}
        aria-label="Пример" data-placeholder="Добавить пример" onInput={() => edit('example')}>
        {paragraphs(initial.example).map((text, index) => <p key={index}>{taskProse(text)}</p>)}
      </div>
    ) : (
      <div className="tf-entry-panel__example">
        <strong>Пример:</strong>{' '}
        <span {...editable} ref={(element) => { exampleRef.current = element; }}
          aria-label="Пример" data-placeholder="Добавить пример" onInput={() => edit('example')}>
          {taskProse(initial.example)}
        </span>
      </div>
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
        {error && <p className="tf-hint" role="alert">{error}</p>}
      </>
    ),
  };
  const action = (
    <div className="task-variant__controls" style={{ '--variant-control-count': 2 } as React.CSSProperties}>
      <div className="task-variant__control-layer task-variant__control-layer--visible">
        <button type="button" className="composer__emoji" aria-label="Отменить правку блока" onClick={onClose}><IconClose aria-hidden="true" /></button>
        <button type="submit" className="composer__emoji task-variant__save" aria-label="Сохранить блок"><IconCheck aria-hidden="true" /></button>
      </div>
    </div>
  );
  return (
    <form ref={formRef} className="task-variant__block task-variant__editing" aria-label={title} onSubmit={save} onKeyDown={(event) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'Enter' && (event.target as HTMLElement).getAttribute('aria-multiline') === 'false') {
        event.preventDefault();
        event.currentTarget.requestSubmit();
      }
    }}>
      {renderPanel ? renderPanel(action, textEditor) : <FormPanel title={title} diary action={action} textEditor={textEditor}>{() => null}</FormPanel>}
    </form>
  );
}
