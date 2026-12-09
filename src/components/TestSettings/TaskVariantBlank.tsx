import { useState, type ReactNode } from 'react';
import { IconCaseEdit, IconPlus } from '../icons';
import IconUp from '../../assets/icons/solar/alt-arrow-up.svg?react';
import IconDown from '../../assets/icons/solar/alt-arrow-down.svg?react';
import IconCopy from '../../assets/icons/solar/copy.svg?react';
import IconTrash from '../../assets/icons/solar/trash-bin-minimalistic.svg?react';
import { useLongPress } from '../../utils/useLongPress';
import { useDoubleActivate } from '../../utils/useDoubleActivate';
import type { TaskVariantBlock, TaskVariantDraft, TaskVariantPrompt } from '../../data/taskVariants';
import { emptyValues, type TaskFormOptions, type TaskSettingsData } from '../../data/taskValues';
import { FormPanel } from './FormPanel';
import { TaskForm } from './TaskForm';
import { TaskVariantEditor, type VariantEditorField } from './TaskVariantEditor';

type Target = { id: string; group?: number };
type Command = 'up' | 'down' | 'copy' | 'remove';

const NEW_BLOCKS = [
  { kind: 'info', label: 'Текст', title: 'Пояснение' },
  { kind: 'text', label: 'Вопрос', title: 'Открытый вопрос' },
  { kind: 'scale', label: 'Шкала', title: 'Оценка' },
] as const;

const interactive = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest('button, a, input, textarea, select, [contenteditable]'));

function EditablePanel({ title, children, onEdit, onDoubleEdit, onSelect, tools }: {
  title: string;
  children: ReactNode;
  onEdit: () => void;
  onDoubleEdit: () => void;
  onSelect?: () => void;
  tools?: ReactNode;
}) {
  const { handlers: press } = useLongPress(onSelect);
  const handlers = 'onPointerDown' in press ? press : undefined;
  const { onPointerUp: doubleTap } = useDoubleActivate(onDoubleEdit, !tools);
  const owns = (target: EventTarget | null, root: HTMLElement) =>
    target instanceof Element && target.closest('.task-variant__block') === root && !interactive(target);
  return (
    <div className="task-variant__block" data-selected={tools ? 'true' : undefined}
      onPointerDown={(event) => {
        if (owns(event.target, event.currentTarget)) handlers?.onPointerDown(event);
      }}
      onPointerMove={handlers?.onPointerMove} onPointerCancel={handlers?.onPointerCancel} onPointerLeave={handlers?.onPointerLeave}
      onPointerUp={(event) => {
        handlers?.onPointerUp();
        if (owns(event.target, event.currentTarget)) doubleTap(event);
      }}
      onContextMenu={(event) => {
        if (owns(event.target, event.currentTarget)) handlers?.onContextMenu(event);
      }}>
      {tools || (
        <button type="button" className="task-variant__edit" aria-label={`Редактировать: ${title}`}
          aria-haspopup="dialog" aria-keyshortcuts={onSelect ? 'Shift+F10' : undefined} onClick={onEdit}
          onKeyDown={(event) => {
            if (onSelect && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
              event.preventDefault();
              onSelect();
            }
          }}>
          <IconCaseEdit aria-hidden="true" />
        </button>
      )}
      <div className="task-variant__panel-body">{children}</div>
    </div>
  );
}

function promptFields(prompt: TaskVariantPrompt): VariantEditorField[] {
  return [
    { key: 'title', label: 'Название блока', value: prompt.title, required: true },
    { key: 'description', label: 'Описание', value: prompt.description, multiline: true },
    { key: 'example', label: 'Пример', value: prompt.example, multiline: true },
  ];
}

function updatePrompt<T extends TaskVariantPrompt>(prompt: T, values: Record<string, string>): T {
  const edited = { ...prompt.edited };
  const out = { ...prompt };
  for (const key of ['title', 'description', 'example'] as const) {
    if (values[key] === prompt[key]) continue;
    edited[key] = true;
    out[key] = values[key];
  }
  return { ...out, edited };
}

function copyBlock(block: TaskVariantBlock): TaskVariantBlock {
  const id = `block-${crypto.randomUUID()}`;
  if (block.kind === 'rules') return { ...block, id, kind: 'info' };
  if (block.kind === 'comment') return { ...block, id, kind: 'text' };
  if (block.kind === 'state') return { ...block, id, kind: 'mood' };
  return { ...block, id, ...(block.kind === 'original' ? { sourceId: block.sourceId ?? block.id } : {}) };
}

export function TaskVariantBlank({ draft, data, form, options, commit }: {
  draft: TaskVariantDraft;
  data: TaskSettingsData;
  form: string;
  options: TaskFormOptions;
  commit: (draft: TaskVariantDraft) => boolean;
}) {
  const [values, setValues] = useState(emptyValues);
  const [selected, setSelected] = useState<Target>();
  const [editing, setEditing] = useState<Target | 'details'>();
  const [inline, setInline] = useState(false);
  const [pendingBlock, setPendingBlock] = useState<TaskVariantBlock>();

  const locate = (target: Target) => draft.blocks.find((block) => block.id === target.id);
  const matches = (target: Target) => selected?.id === target.id && selected.group === target.group;
  function startEdit(target: Target | 'details', quick = false) {
    setSelected(undefined);
    setInline(quick);
    setEditing(target);
  }

  function changeOrder<T>(items: T[], index: number, command: Command, copy: (item: T) => T): T[] {
    const next = [...items];
    if (command === 'copy') next.splice(index + 1, 0, copy(next[index]));
    else if (command === 'remove') next.splice(index, 1);
    else {
      const other = index + (command === 'up' ? -1 : 1);
      [next[index], next[other]] = [next[other], next[index]];
    }
    return next;
  }

  function runCommand(target: Target, command: Command) {
    const blockIndex = draft.blocks.findIndex(({ id }) => id === target.id);
    if (blockIndex < 0) return;
    const block = draft.blocks[blockIndex];
    const group = target.group;
    let blocks: TaskVariantBlock[];
    if (group === undefined) {
      blocks = changeOrder(draft.blocks, blockIndex, command, copyBlock);
    } else if (block.groups) {
      const groups = changeOrder(block.groups, group, command, (prompt) => ({ ...prompt, copyId: `group-${crypto.randomUUID()}` }));
      blocks = draft.blocks.map((item) => item === block ? { ...block, groups } : item);
    } else {
      return;
    }
    if (commit({ ...draft, blocks })) {
      if (command === 'remove') setSelected(undefined);
      else if (group !== undefined && (command === 'up' || command === 'down')) {
        setSelected({ ...target, group: group + (command === 'up' ? -1 : 1) });
      }
    }
  }

  function decorate(id: string, title: string, panel: ReactNode, group?: number) {
    const block = locate({ id });
    const target = { id, group };
    const index = group ?? draft.blocks.findIndex((item) => item.id === id);
    const count = group === undefined ? draft.blocks.length : block?.groups?.length ?? 0;
    const active = matches(target);
    if (inline && editing && editing !== 'details' && editing.id === id && editing.group === group && blockEditor) {
      return <div key={id + (group ?? '')}>{blockEditor}</div>;
    }
    return (
      <EditablePanel key={group === undefined ? id : block?.groups?.[group]?.copyId ?? block?.groups?.[group]?.sourceIndex ?? group}
        title={title} onEdit={() => startEdit(target)} onDoubleEdit={() => startEdit(target, true)}
        onSelect={() => setSelected(active ? undefined : target)}
        tools={active && (
          <div className="task-variant__tools" role="group" aria-label={`Действия блока «${title}»`}>
            <button type="button" aria-label="Поместить выше" disabled={index <= 0} onClick={() => runCommand(target, 'up')}><IconUp aria-hidden="true" /></button>
            <button type="button" aria-label="Поместить ниже" disabled={index >= count - 1} onClick={() => runCommand(target, 'down')}><IconDown aria-hidden="true" /></button>
            <button type="button" aria-label="Скопировать блок" onClick={() => runCommand(target, 'copy')}><IconCopy aria-hidden="true" /></button>
            <button type="button" aria-label="Удалить блок" disabled={count <= 1} onClick={() => runCommand(target, 'remove')}><IconTrash aria-hidden="true" /></button>
            <button type="button" aria-label="Снять выделение" onClick={() => setSelected(undefined)}>×</button>
          </div>
        )}>
        {panel}
      </EditablePanel>
    );
  }

  function addBlock({ kind, title }: (typeof NEW_BLOCKS)[number]) {
    const block: TaskVariantBlock = {
      id: `block-${crypto.randomUUID()}`, kind, title, description: '', example: '',
      ...(kind === 'scale' ? { low: 'Совсем нет', high: 'Максимальная оценка' } : {}),
    };
    setPendingBlock(block);
    startEdit({ id: block.id });
  }

  const details: VariantEditorField[] = [
    { key: 'title', label: 'Название задания', value: draft.title, required: true },
    { key: 'duration', label: 'Время выполнения', value: draft.duration ?? data.duration, required: true },
    { key: 'age', label: 'Возраст', value: draft.age ?? data.age, required: true },
    { key: 'cardDescription', label: 'Описание для карточки в чате', value: draft.cardDescription, multiline: true },
    { key: 'description', label: 'Описание задания', value: draft.description, multiline: true },
    { key: 'goal', label: 'Цель задания', value: draft.goal, multiline: true },
  ];
  const block = editing && editing !== 'details' ? pendingBlock ?? locate(editing) : undefined;
  const group = editing && editing !== 'details' ? editing.group : undefined;
  const prompt = group === undefined ? block : block?.groups?.[group];
  const closeEditor = () => { setEditing(undefined); setPendingBlock(undefined); setInline(false); };

  function saveBlock(fields: Record<string, string>) {
    if (!block || !prompt) return false;
    const updated = group === undefined
      ? { ...updatePrompt(block, fields), ...(block.kind === 'scale' ? { low: fields.low, high: fields.high } : {}) }
      : { ...block, groups: block.groups?.map((item, index) => index === group ? updatePrompt(item, fields) : item) };
    return commit({ ...draft, blocks: pendingBlock ? [...draft.blocks, updated] : draft.blocks.map((item) => item === block ? updated : item) });
  }

  const detailsEditor = editing === 'details' && (
    <TaskVariantEditor inline={inline} title="Параметры задания" fields={details} onClose={closeEditor} onSave={(fields) => commit({ ...draft, ...fields })} />
  );
  const blockEditor = prompt && (
    <TaskVariantEditor inline={inline} title={pendingBlock ? 'Новый блок' : 'Редактирование блока'} onClose={closeEditor}
      fields={[
        ...promptFields(prompt),
        ...(block?.kind === 'scale' ? [
          { key: 'low', label: 'Подпись к 0', value: block.low ?? '' },
          { key: 'high', label: 'Подпись к 10', value: block.high ?? '' },
        ] : []),
      ]} onSave={saveBlock} />
  );

  return (
    <>
      {inline && detailsEditor ? detailsEditor : (
      <EditablePanel title="Параметры задания" onEdit={() => startEdit('details')} onDoubleEdit={() => startEdit('details', true)}>
        <FormPanel title="Параметры задания" diary>
          {() => (
            <dl className="task-variant__details">
              {details.slice(0, 3).map(({ label, key, value }) =>
                <div key={key}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </FormPanel>
      </EditablePanel>
      )}
      <TaskForm data={data} form={form} options={options} values={values} onChange={setValues} rules decorate={decorate} />
      <div className="task-variant__add" role="group" aria-label="Добавить блок">
        {NEW_BLOCKS.map((type) => (
          <button key={type.kind} type="button" onClick={() => addBlock(type)}><IconPlus aria-hidden="true" />{type.label}</button>
        ))}
      </div>
      {!inline && (detailsEditor || blockEditor)}
    </>
  );
}
