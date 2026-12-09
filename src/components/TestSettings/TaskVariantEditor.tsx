import { useId, useRef, useState, type FormEvent } from 'react';
import { type TaskVariantBlock, type TaskVariantDraft, type TaskVariantPrompt, saveTaskVariant } from '../../data/taskVariants';
import { Frame } from '../Frame/Frame';
import IconUp from '../../assets/icons/solar/alt-arrow-up.svg?react';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import IconDelete from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import './TaskVariantEditor.css';

const NEW_BLOCKS = [
  { kind: 'info', label: 'Текст', title: 'Пояснение' },
  { kind: 'text', label: 'Вопрос', title: 'Открытый вопрос' },
  { kind: 'scale', label: 'Шкала', title: 'Оценка' },
] as const;

type PromptKey = 'title' | 'description' | 'example';

function TextField({ label, value, onChange, required, multiline = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  multiline?: boolean;
}) {
  return (
    <label className="task-variant__field">
      <span>{label}</span>
      {multiline
        ? <textarea value={value} required={required} rows={3} onChange={(event) => onChange(event.target.value)} />
        : <input type="text" value={value} required={required} onChange={(event) => onChange(event.target.value)} />}
    </label>
  );
}

function PromptFields({ prompt, onChange }: { prompt: TaskVariantPrompt; onChange: (key: PromptKey, value: string) => void }) {
  return (
    <>
      <TextField label="Название блока" value={prompt.title} required onChange={(value) => onChange('title', value)} />
      <TextField label="Текст или описание" value={prompt.description} onChange={(value) => onChange('description', value)} multiline />
      <TextField label="Пример" value={prompt.example} onChange={(value) => onChange('example', value)} multiline />
    </>
  );
}

function cleanPrompt<T extends TaskVariantPrompt>(prompt: T): T {
  return { ...prompt, title: prompt.title.trim(), description: prompt.description.trim(), example: prompt.example.trim() };
}

interface TaskVariantEditorProps {
  initial: TaskVariantDraft;
  onClose: () => void;
  onSaved: (id: string) => void;
}

export function TaskVariantEditor({ initial, onClose, onSaved }: TaskVariantEditorProps) {
  const formId = useId();
  const initialDraft = useRef(initial);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const update = (patch: Partial<TaskVariantDraft>) => {
    setError('');
    setDraft((current) => ({ ...current, ...patch }));
  };

  function setBlockText(id: string, key: PromptKey, value: string, groupIndex?: number) {
    update({ blocks: draft.blocks.map((block) => {
      if (block.id !== id) return block;
      if (groupIndex !== undefined) {
        return { ...block, groups: block.groups?.map((group, index) => index === groupIndex
          ? { ...group, [key]: value, edited: { ...group.edited, [key]: true } }
          : group) };
      }
      const edited = block.kind === 'original' ? { ...block.edited, [key]: true } : undefined;
      return { ...block, edited, [key]: value };
    }) });
  }

  function setScaleLabel(id: string, key: 'low' | 'high', value: string) {
    update({ blocks: draft.blocks.map((block) => block.id === id ? { ...block, [key]: value } : block) });
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= draft.blocks.length) return;
    const blocks = [...draft.blocks];
    [blocks[index], blocks[next]] = [blocks[next], blocks[index]];
    update({ blocks });
  }

  function addBlock({ kind, title }: (typeof NEW_BLOCKS)[number]) {
    const block: TaskVariantBlock = {
      id: `block-${crypto.randomUUID()}`, kind, title, description: '', example: '',
      ...(kind === 'scale' ? { low: 'Совсем нет', high: 'Максимальная оценка' } : {}),
    };
    update({ blocks: [...draft.blocks, block] });
    requestAnimationFrame(() => document.getElementById(block.id)?.querySelector('input')?.focus());
  }

  function close() {
    if (draft === initialDraft.current || window.confirm('Закрыть редактор без сохранения?')) onClose();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.blocks.length || draft.blocks.some((block) =>
      !block.title.trim() || block.groups?.some((group) => !group.title.trim()))) {
      setError('Укажите название задания и названия всех блоков. Добавьте хотя бы один блок.');
      return;
    }
    const clean = {
      ...draft,
      title: draft.title.trim(),
      cardDescription: draft.cardDescription.trim(),
      description: draft.description.trim(),
      goal: draft.goal.trim(),
      rules: draft.rules.trim(),
      blocks: draft.blocks.map((block) => ({
        ...cleanPrompt(block),
        groups: block.groups?.map(cleanPrompt),
        low: block.low?.trim(),
        high: block.high?.trim(),
      })),
    };
    let variant;
    try {
      variant = saveTaskVariant(clean);
    } catch {
      setError('Не удалось сохранить вариант в браузере. Попробуйте ещё раз.');
      return;
    }
    onSaved(variant.id);
  }

  return (
    <Frame title="Свой вариант задания" subtitle="Сохраняется в библиотеке на этом устройстве" onClose={close}
      footer={
        <div className="task-variant__actions">
          {error && <p className="task-variant__error" role="alert">{error}</p>}
          <div className="task-variant__buttons" role="group" aria-label="Добавить блок">
            {NEW_BLOCKS.map((type) => (
              <button type="button" key={type.kind} className="sheet__button" onClick={() => addBlock(type)}>+ {type.label}</button>
            ))}
          </div>
          <div className="task-variant__buttons">
            <button type="button" className="sheet__button" onClick={close}>Отмена</button>
            <button type="submit" className="sheet__button sheet__button--primary" form={formId}>Сохранить</button>
          </div>
        </div>
      }>
      <form className="task-variant" id={formId} onSubmit={save}>
        <section className="task-variant__panel" aria-labelledby={`${formId}-details`}>
          <h3 id={`${formId}-details`}>Задание</h3>
          <TextField label="Название задания" value={draft.title} required onChange={(title) => update({ title })} />
          <TextField label="Описание карточки" value={draft.cardDescription} onChange={(cardDescription) => update({ cardDescription })} multiline />
          <TextField label="Описание задания" value={draft.description} onChange={(description) => update({ description })} multiline />
          <TextField label="Цель задания" value={draft.goal} onChange={(goal) => update({ goal })} multiline />
          <TextField label="Регламент выполнения" value={draft.rules} onChange={(rules) => update({ rules, rulesEdited: true })} multiline />
        </section>

        {draft.blocks.map((block, index) => (
          <section id={block.id} key={block.id} className="task-variant__panel" aria-label={`Блок «${block.title}»`}>
            <header className="task-variant__head">
              <h3>{block.title || 'Блок задания'}</h3>
              <div className="task-variant__order">
                <button type="button" disabled={index === 0} onClick={() => moveBlock(index, -1)} aria-label="Переместить выше"><IconUp aria-hidden="true" /></button>
                <button type="button" disabled={index === draft.blocks.length - 1} onClick={() => moveBlock(index, 1)} aria-label="Переместить ниже"><IconDown aria-hidden="true" /></button>
                <button type="button" onClick={() => update({ blocks: draft.blocks.filter(({ id }) => id !== block.id) })} aria-label="Убрать блок"><IconDelete aria-hidden="true" /></button>
              </div>
            </header>
            <PromptFields prompt={block} onChange={(key, value) => setBlockText(block.id, key, value)} />
            {block.groups?.map((group, groupIndex) => (
              <fieldset key={groupIndex} className="task-variant__group">
                <legend>{group.title || 'Блок записи'}</legend>
                <PromptFields prompt={group} onChange={(key, value) => setBlockText(block.id, key, value, groupIndex)} />
              </fieldset>
            ))}
            {block.kind === 'scale' && (
              <div className="task-variant__ends">
                <TextField label="Подпись к 0" value={block.low ?? ''} onChange={(value) => setScaleLabel(block.id, 'low', value)} />
                <TextField label="Подпись к 10" value={block.high ?? ''} onChange={(value) => setScaleLabel(block.id, 'high', value)} />
              </div>
            )}
          </section>
        ))}
      </form>
    </Frame>
  );
}
